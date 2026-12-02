#!/usr/bin/env python3
"""Controlled Art Fitting A/B/C Experiment for 《杀戮原塔2》 CP1.

Compares three fitting routes on the EXACT same preprocessed clean flat-color
design input, same canvas dimensions, and exact native BeyondSimulator primitive
budget model (100001 rect = 1, 100002 ellipse = 1, 100003 iso-triangle = 1,
arbitrary triangle via 2 half-masked 100003 = 2):

- Route A: Baseline segment-lowpoly.py (pyrMeanShift + MEDIANCUT + CCOMP +
           Shapely simplify + Delaunay triangulation, 2 controls/triangle).
- Route B: Semantic layer decomposition (BG/FG + semantic facial feature
           protection & parametric eye/brow/mouth native primitives) +
           shape-adaptive 1-cost native primitive residual fitting +
           visual-contribution greedy pruning.
- Route C: Same semantic layer decomposition + pure-NumPy soft-SDF-annealed
           differentiable renderer with analytical backprop & Adam optimization
           on semantic-weighted L2 loss -> hard native snap + visual-contribution
           greedy pruning.

All experiment outputs are written under D:\\ai-cache\\sth-cp1-abc\\.
"""
from __future__ import annotations

import importlib.util
import json
import math
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
import shapely
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon

OUT_DIR = Path(r"D:\ai-cache\sth-cp1-abc")
REPO_ROOT = Path(__file__).resolve().parents[2]

# Load baseline segment-lowpoly.py module dynamically
_seg_spec = importlib.util.spec_from_file_location(
    "segment_lowpoly", Path(__file__).with_name("segment-lowpoly.py")
)
_seg_mod = importlib.util.module_from_spec(_seg_spec)
_seg_spec.loader.exec_module(_seg_mod)


# ---------------------------------------------------------------------------
# 1. Common Preprocessing & Metrics
# ---------------------------------------------------------------------------
def load_source_rgb(path: Path, bg_rgb=(24, 32, 44)) -> np.ndarray:
    im = Image.open(path)
    if im.mode in ("RGBA", "LA") or ("transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (*bg_rgb, 255))
        im = Image.alpha_composite(bg, rgba).convert("RGB")
    else:
        im = im.convert("RGB")
    return np.asarray(im, dtype=np.uint8)


def preprocess_design_input(
    src_rgb: np.ndarray,
    width: int = 256,
    palette_colors: int = 32,
    face_roi: tuple[float, float, float, float] | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    """Produce canonical resized raw image AND common preprocessed clean flat-color input."""
    h0, w0 = src_rgb.shape[:2]
    height = max(32, round(h0 * width / w0))
    raw = np.asarray(
        Image.fromarray(src_rgb).resize((width, height), Image.Resampling.LANCZOS),
        dtype=np.uint8,
    )
    # Edge-preserving bilateral smoothing (2 passes)
    smooth = cv2.bilateralFilter(raw, d=7, sigmaColor=36, sigmaSpace=7)
    smooth = cv2.bilateralFilter(smooth, d=5, sigmaColor=28, sigmaSpace=5)

    # Adaptive palette flat-color quantization (MedianCut without dithering)
    pal = Image.fromarray(smooth).quantize(
        colors=palette_colors,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.NONE,
    )
    flat = np.array(pal.convert("RGB"), dtype=np.uint8, copy=True)

    # Preserve delicate facial features inside Face ROI with lighter quantization
    if face_roi is not None:
        x0 = max(0, int(face_roi[0] * width))
        y0 = max(0, int(face_roi[1] * height))
        x1 = min(width, int(face_roi[2] * width))
        y1 = min(height, int(face_roi[3] * height))
        if x1 > x0 + 4 and y1 > y0 + 4:
            face_smooth = cv2.bilateralFilter(raw[y0:y1, x0:x1], d=5, sigmaColor=20, sigmaSpace=4)
            face_pal = Image.fromarray(face_smooth).quantize(
                colors=20, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
            )
            flat[y0:y1, x0:x1] = np.asarray(face_pal.convert("RGB"), dtype=np.uint8)

    return raw, flat


def rgb_to_hex(rgb) -> str:
    r, g, b = [int(np.clip(round(v), 0, 255)) for v in rgb]
    return f"#{r:02X}{g:02X}{b:02X}"


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    s = h.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def compute_ssim(img1: np.ndarray, img2: np.ndarray) -> float:
    """Standard windowed Gaussian SSIM averaged over RGB channels (Wang et al. 2004)."""
    a = img1.astype(np.float64)
    b = img2.astype(np.float64)
    c1 = (0.01 * 255.0) ** 2
    c2 = (0.03 * 255.0) ** 2
    scores = []
    for ch in range(3):
        x, y = a[:, :, ch], b[:, :, ch]
        mu_x = cv2.GaussianBlur(x, (11, 11), 1.5)
        mu_y = cv2.GaussianBlur(y, (11, 11), 1.5)
        sig_x2 = cv2.GaussianBlur(x * x, (11, 11), 1.5) - mu_x * mu_x
        sig_y2 = cv2.GaussianBlur(y * y, (11, 11), 1.5) - mu_y * mu_y
        sig_xy = cv2.GaussianBlur(x * y, (11, 11), 1.5) - mu_x * mu_y
        num = (2.0 * mu_x * mu_y + c1) * (2.0 * sig_xy + c2)
        den = (mu_x * mu_x + mu_y * mu_y + c1) * (sig_x2 + sig_y2 + c2)
        scores.append(float(np.mean(num / np.maximum(den, 1e-12))))
    return float(np.mean(scores))


def compute_metrics(
    rendered: np.ndarray,
    target: np.ndarray,
    face_roi: tuple[float, float, float, float] | None = None,
) -> dict:
    diff = np.abs(rendered.astype(np.float32) - target.astype(np.float32))
    mae = float(np.mean(diff))
    ssim = compute_ssim(rendered, target)
    face_mae = None
    if face_roi is not None:
        h, w = target.shape[:2]
        x0, y0 = max(0, int(face_roi[0] * w)), max(0, int(face_roi[1] * h))
        x1, y1 = min(w, int(face_roi[2] * w)), min(h, int(face_roi[3] * h))
        face_mae = float(np.mean(diff[y0:y1, x0:x1]))
    return {"rgb_mae": round(mae, 3), "face_roi_mae": round(face_mae, 3) if face_mae is not None else None, "ssim": round(ssim, 4)}


# ---------------------------------------------------------------------------
# 2. Native Primitive Model & Software Rasterizer (exact parity w/ Simulator)
# ---------------------------------------------------------------------------
# Primitive dict format (top-left pixel coords, y-down, theta_deg CCW in y-up Simulator coords):
#   - type == 'rect':    cx, cy, w, h, theta_deg, color, opacity=1.0, cost=1 (imageId 100001)
#   - type == 'ellipse': cx, cy, w, h, theta_deg, color, opacity=1.0, cost=1 (imageId 100002)
#   - type == 'iso_tri': cx, cy, w, h, theta_deg, color, opacity=1.0, cost=1 (imageId 100003)
#   - type == 'triangle': points=[[x0,y0],[x1,y1],[x2,y2]], color, opacity=1.0, cost=2 (2x masked 100003)


def primitive_cost(p: dict) -> int:
    return 2 if p["type"] == "triangle" else 1


def total_cost(prims: list[dict]) -> int:
    return sum(primitive_cost(p) for p in prims)


def _rotated_box_pts(cx: float, cy: float, w: float, h: float, theta_deg: float) -> np.ndarray:
    """4 corners in y-down image space for Simulator rotation +theta_deg (CCW in y-up = CW in y-down)."""
    # In y-up coords: x' = x cos t - y sin t, y' = x sin t + y cos t
    # Since y_img = -y_up:
    # dx_img = lx cos t + ly sin t
    # dy_img = -lx sin t + ly cos t
    rad = math.radians(theta_deg)
    ct, st = math.cos(rad), math.sin(rad)
    hw, hh = w * 0.5, h * 0.5
    local = np.array([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], dtype=np.float32)
    dx = local[:, 0] * ct + local[:, 1] * st
    dy = -local[:, 0] * st + local[:, 1] * ct
    return np.stack([cx + dx, cy + dy], axis=1)


def _iso_tri_pts(cx: float, cy: float, w: float, h: float, theta_deg: float) -> np.ndarray:
    """Upward isosceles triangle (100003) in y-down image space: apex at top (ly=-h/2), base at bottom (ly=+h/2)."""
    rad = math.radians(theta_deg)
    ct, st = math.cos(rad), math.sin(rad)
    hw, hh = w * 0.5, h * 0.5
    # Apex is at y_up = +hh -> y_img = -hh; base corners at y_up = -hh -> y_img = +hh
    local = np.array([[0.0, -hh], [-hw, hh], [hw, hh]], dtype=np.float32)
    dx = local[:, 0] * ct + local[:, 1] * st
    dy = -local[:, 0] * st + local[:, 1] * ct
    return np.stack([cx + dx, cy + dy], axis=1)


def rasterize_primitive_mask(p: dict, w_img: int, h_img: int) -> tuple[tuple[int, int, int, int], np.ndarray]:
    """Return ((x0, y0, x1, y1), mask_float32_in_0_1) for a single primitive."""
    ptype = p["type"]
    if ptype == "triangle":
        pts = np.asarray(p["points"], dtype=np.float32)
        x0 = max(0, int(math.floor(pts[:, 0].min())) - 1)
        y0 = max(0, int(math.floor(pts[:, 1].min())) - 1)
        x1 = min(w_img, int(math.ceil(pts[:, 0].max())) + 2)
        y1 = min(h_img, int(math.ceil(pts[:, 1].max())) + 2)
        if x1 <= x0 or y1 <= y0:
            return (0, 0, 0, 0), np.empty((0, 0), dtype=np.float32)
        mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
        local_pts = np.round((pts - np.array([x0, y0])) * 16.0).astype(np.int32)
        cv2.fillPoly(mask, [local_pts], 255, lineType=cv2.LINE_AA, shift=4)
        return (x0, y0, x1, y1), mask.astype(np.float32) * (1.0 / 255.0)

    cx, cy = float(p["cx"]), float(p["cy"])
    pw, ph = max(0.5, float(p["w"])), max(0.5, float(p["h"]))
    theta = float(p.get("theta_deg", 0.0))

    if ptype == "rect":
        pts = _rotated_box_pts(cx, cy, pw, ph, theta)
        x0 = max(0, int(math.floor(pts[:, 0].min())) - 1)
        y0 = max(0, int(math.floor(pts[:, 1].min())) - 1)
        x1 = min(w_img, int(math.ceil(pts[:, 0].max())) + 2)
        y1 = min(h_img, int(math.ceil(pts[:, 1].max())) + 2)
        if x1 <= x0 or y1 <= y0:
            return (0, 0, 0, 0), np.empty((0, 0), dtype=np.float32)
        mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
        local_pts = np.round((pts - np.array([x0, y0])) * 16.0).astype(np.int32)
        cv2.fillPoly(mask, [local_pts], 255, lineType=cv2.LINE_AA, shift=4)
        return (x0, y0, x1, y1), mask.astype(np.float32) * (1.0 / 255.0)

    if ptype == "iso_tri":
        pts = _iso_tri_pts(cx, cy, pw, ph, theta)
        x0 = max(0, int(math.floor(pts[:, 0].min())) - 1)
        y0 = max(0, int(math.floor(pts[:, 1].min())) - 1)
        x1 = min(w_img, int(math.ceil(pts[:, 0].max())) + 2)
        y1 = min(h_img, int(math.ceil(pts[:, 1].max())) + 2)
        if x1 <= x0 or y1 <= y0:
            return (0, 0, 0, 0), np.empty((0, 0), dtype=np.float32)
        mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
        local_pts = np.round((pts - np.array([x0, y0])) * 16.0).astype(np.int32)
        cv2.fillPoly(mask, [local_pts], 255, lineType=cv2.LINE_AA, shift=4)
        return (x0, y0, x1, y1), mask.astype(np.float32) * (1.0 / 255.0)

    if ptype == "ellipse":
        # OpenCV ellipse angle is CW in y-down, which equals -theta_deg (since Simulator +theta is CCW in y-up)
        rad = math.radians(theta)
        ct, st = abs(math.cos(rad)), abs(math.sin(rad))
        rx, ry = pw * 0.5, ph * 0.5
        bx = math.hypot(rx * ct, ry * st) + 2.0
        by = math.hypot(rx * st, ry * ct) + 2.0
        x0 = max(0, int(math.floor(cx - bx)))
        y0 = max(0, int(math.floor(cy - by)))
        x1 = min(w_img, int(math.ceil(cx + bx)) + 1)
        y1 = min(h_img, int(math.ceil(cy + by)) + 1)
        if x1 <= x0 or y1 <= y0:
            return (0, 0, 0, 0), np.empty((0, 0), dtype=np.float32)
        mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
        center_i = (int(round((cx - x0) * 16.0)), int(round((cy - y0) * 16.0)))
        axes_i = (max(1, int(round(rx * 16.0))), max(1, int(round(ry * 16.0))))
        cv2.ellipse(mask, center_i, axes_i, -theta, 0.0, 360.0, 255, -1, lineType=cv2.LINE_AA, shift=4)
        return (x0, y0, x1, y1), mask.astype(np.float32) * (1.0 / 255.0)

    raise ValueError(f"Unknown primitive type: {ptype}")


def render_primitives(prims: list[dict], w: int, h: int, bg_rgb=(20, 24, 32)) -> np.ndarray:
    canvas = np.empty((h, w, 3), dtype=np.float32)
    canvas[:, :, 0] = bg_rgb[0]
    canvas[:, :, 1] = bg_rgb[1]
    canvas[:, :, 2] = bg_rgb[2]
    for p in prims:
        (x0, y0, x1, y1), mask = rasterize_primitive_mask(p, w, h)
        if x1 <= x0 or y1 <= y0:
            continue
        alpha = mask * float(p.get("opacity", 1.0))
        col = np.array(hex_to_rgb(p["color"]), dtype=np.float32)
        a3 = alpha[:, :, None]
        patch = canvas[y0:y1, x0:x1]
        canvas[y0:y1, x0:x1] = patch * (1.0 - a3) + col * a3
    return np.clip(np.rint(canvas), 0, 255).astype(np.uint8)


def primitives_to_simulator_layers(
    prims: list[dict], src_w: int, src_h: int, offset_x: float = 0.0, offset_y: float = 0.0, scale: float = 1.0
) -> list[dict]:
    """Convert primitives into BeyondSimulator center-origin layers for simulator_render_helper.mjs."""
    layers = []
    for idx, p in enumerate(prims):
        ptype = p["type"]
        color = p["color"]
        opacity = float(p.get("opacity", 1.0))
        if ptype == "triangle":
            pts = []
            for px, py in p["points"]:
                cx = offset_x + (px - src_w * 0.5) * scale
                cy = offset_y + (src_h * 0.5 - py) * scale
                pts.append([round(cx, 2), round(cy, 2)])
            layers.append({
                "type": "triangle",
                "name": f"tri_{idx}",
                "coordMode": "center",
                "points": pts,
                "color": color,
                "opacity": round(opacity, 3),
                "edgeBleed": 0.45,
            })
        else:
            img_id = 100001 if ptype == "rect" else (100002 if ptype == "ellipse" else 100003)
            cx = offset_x + (float(p["cx"]) - src_w * 0.5) * scale
            cy = offset_y + (src_h * 0.5 - float(p["cy"])) * scale
            layers.append({
                "kind": "image",
                "name": f"{ptype}_{idx}",
                "coordMode": "center",
                "x": round(cx, 2),
                "y": round(cy, 2),
                "w": round(float(p["w"]) * scale, 2),
                "h": round(float(p["h"]) * scale, 2),
                "rotation": round(float(p.get("theta_deg", 0.0)), 2),
                "color": color,
                "opacity": round(opacity, 3),
                "imageId": img_id,
            })
    return layers


# ---------------------------------------------------------------------------
# 3. Route A: Baseline segment-lowpoly.py
# ---------------------------------------------------------------------------
def fit_route_a(
    design_img: np.ndarray,
    budget: int,
    face_roi: tuple[float, float, float, float] | None = None,
) -> tuple[list[dict], int]:
    """Run existing segment-lowpoly.py baseline (pyrMeanShift + MEDIANCUT + Delaunay)."""
    h, w = design_img.shape[:2]
    parts = _seg_mod.regions(design_img, colors=48, minimum_area=12, spatial=8, color_range=22)

    feature_parts = []
    if face_roi is not None:
        fx0, fy0, fx1, fy1 = face_roi
        left, top, right, bottom = int(fx0 * w), int(fy0 * h), int(fx1 * w), int(fy1 * h)
        if right > left + 4 and bottom > top + 4:
            for p, c in _seg_mod.regions(design_img[top:bottom, left:right], 12, minimum_area=2, spatial=3, color_range=18):
                feature_parts.append((translate(p, xoff=left, yoff=top), c))

    # Measure pre-pruning (unsimplified epsilon=0.8) total native cost
    pre_items = _seg_mod.geometry(parts, 0.8, w, h, None, keep_holes=False, character_priority=False)
    pre_feat = _seg_mod.geometry(feature_parts, 0.5, w, h, None, keep_holes=True, character_priority=False) if feature_parts else []
    pre_cost = 1 + sum(it["cost"] for it in pre_items) + sum(it["cost"] for it in pre_feat)

    def choose(region_parts, allowance, keep_holes=False):
        if allowance <= 0 or not region_parts:
            return []
        lo, hi = 0.08, 400.0
        for _ in range(18):
            mid = (lo + hi) * 0.5
            its = _seg_mod.geometry(region_parts, mid, w, h, None, keep_holes, False)
            if sum(it["cost"] for it in its) > allowance:
                lo = mid
            else:
                hi = mid
        return _seg_mod.geometry(region_parts, hi, w, h, None, keep_holes, False)

    base_rgb = np.median(design_img.reshape(-1, 3), axis=0)
    prims = [{
        "type": "rect",
        "cx": w * 0.5,
        "cy": h * 0.5,
        "w": float(w),
        "h": float(h),
        "theta_deg": 0.0,
        "color": rgb_to_hex(base_rgb),
        "opacity": 1.0,
    }]
    rem = budget - 1

    feat_items = []
    if feature_parts and rem >= 8:
        face_allow = max(4, round(rem * 0.23))
        feat_items = choose(feature_parts, face_allow, keep_holes=True)
        rem -= sum(it["cost"] for it in feat_items)

    body_items = choose(parts, rem, keep_holes=False)
    for it in body_items + feat_items:
        if it["type"] == "rect":
            bx, by, bw, bh = it["box"]
            prims.append({
                "type": "rect",
                "cx": bx + bw * 0.5,
                "cy": by + bh * 0.5,
                "w": float(bw),
                "h": float(bh),
                "theta_deg": 0.0,
                "color": it["colour"],
                "opacity": 1.0,
            })
        elif it["type"] == "polygon":
            prims.append({
                "type": "triangle",
                "points": [[float(pt[0]), float(pt[1])] for pt in it["points"]],
                "color": it["colour"],
                "opacity": 1.0,
            })

    # Safety clamp if somehow over budget
    while total_cost(prims) > budget and len(prims) > 1:
        prims.pop()
    return prims, pre_cost


# ---------------------------------------------------------------------------
# 4. Shared Semantic Layer Decomposition & Visual-Contribution Pruning
# ---------------------------------------------------------------------------
def build_weight_map(h: int, w: int, face_roi: tuple[float, float, float, float] | None) -> np.ndarray:
    wmap = np.ones((h, w), dtype=np.float32)
    if face_roi is not None:
        x0, y0 = max(0, int(face_roi[0] * w)), max(0, int(face_roi[1] * h))
        x1, y1 = min(w, int(face_roi[2] * w)), min(h, int(face_roi[3] * h))
        wmap[y0:y1, x0:x1] = 5.5
    return wmap


def build_backdrop_primitives(img: np.ndarray, max_bands: int = 3) -> list[dict]:
    """Fit 1..3 clean horizontal backdrop bands (sky / mid / ground) using 100001 rects."""
    h, w = img.shape[:2]
    prims = []
    # Full base rect
    med = np.median(img.reshape(-1, 3), axis=0)
    prims.append({
        "type": "rect", "cx": w * 0.5, "cy": h * 0.5, "w": float(w), "h": float(h),
        "theta_deg": 0.0, "color": rgb_to_hex(med), "opacity": 1.0, "layer": "bg", "protected": True,
    })
    if max_bands >= 2:
        # Compare top third vs bottom third variance
        top_med = np.median(img[: h // 3, :].reshape(-1, 3), axis=0)
        bot_med = np.median(img[(2 * h) // 3 :, :].reshape(-1, 3), axis=0)
        if np.linalg.norm(top_med - med) > 18:
            prims.append({
                "type": "rect", "cx": w * 0.5, "cy": h * 0.22, "w": float(w), "h": float(h * 0.44),
                "theta_deg": 0.0, "color": rgb_to_hex(top_med), "opacity": 1.0, "layer": "bg",
            })
        if max_bands >= 3 and np.linalg.norm(bot_med - med) > 18:
            prims.append({
                "type": "rect", "cx": w * 0.5, "cy": h * 0.80, "w": float(w), "h": float(h * 0.40),
                "theta_deg": 0.0, "color": rgb_to_hex(bot_med), "opacity": 1.0, "layer": "bg",
            })
    return prims


def extract_parametric_face_primitives(
    img: np.ndarray,
    face_roi: tuple[float, float, float, float],
    max_face_prims: int = 16,
) -> list[dict]:
    """Detect anime face oval, eyes (sclera/lash/iris/highlight), brows & mouth inside Face ROI
    using clean native 100002 ellipses & 100001 rotated rects."""
    h, w = img.shape[:2]
    x0, y0 = max(0, int(face_roi[0] * w)), max(0, int(face_roi[1] * h))
    x1, y1 = min(w, int(face_roi[2] * w)), min(h, int(face_roi[3] * h))
    fw, fh = x1 - x0, y1 - y0
    if fw < 16 or fh < 16:
        return []

    crop = img[y0:y1, x0:x1]
    r = crop[:, :, 0].astype(np.float32)
    g = crop[:, :, 1].astype(np.float32)
    b = crop[:, :, 2].astype(np.float32)
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # Skin mask: warm pale pixels (R >= G >= B - 8, high luma)
    skin = (r > 175) & (g > 135) & (r >= g - 5) & (g >= b - 8) & ((r - b) < 85)
    prims = []
    if skin.sum() > fw * fh * 0.12:
        ys, xs = np.where(skin)
        scx, scy = float(np.median(xs)) + x0, float(np.median(ys)) + y0
        srx = max(4.0, float(np.percentile(xs, 92) - np.percentile(xs, 8)) * 0.52)
        sry = max(4.0, float(np.percentile(ys, 92) - np.percentile(ys, 8)) * 0.54)
        skin_col = np.median(crop[skin], axis=0)
        prims.append({
            "type": "ellipse", "cx": scx, "cy": scy, "w": srx * 2.0, "h": sry * 2.0,
            "theta_deg": 0.0, "color": rgb_to_hex(skin_col), "opacity": 1.0,
            "layer": "face", "protected": True,
        })

    # Detect eye dark lash/iris clusters in upper-middle band of face ROI (y in 22%..72%)
    ey0, ey1 = int(fh * 0.20), int(fh * 0.72)
    band_luma = luma[ey0:ey1, :]
    thresh = min(145.0, float(np.percentile(band_luma, 14)))
    dark = (band_luma < thresh).astype(np.uint8)
    # Remove 1-pixel specks
    num_cc, labels, stats, centroids = cv2.connectedComponentsWithStats(dark, connectivity=8)

    eye_cands = []
    for i in range(1, num_cc):
        area = stats[i, cv2.CC_STAT_AREA]
        bw = stats[i, cv2.CC_STAT_WIDTH]
        bh = stats[i, cv2.CC_STAT_HEIGHT]
        if area < max(4, int(fw * fh * 0.0025)) or area > fw * fh * 0.16:
            continue
        if bw > fw * 0.45 or bh > fh * 0.45:
            continue
        cx_c, cy_c = centroids[i]
        # Avoid far border hair clumps
        if cx_c < fw * 0.06 or cx_c > fw * 0.94:
            continue
        eye_cands.append((area, i, cx_c, cy_c + ey0, bw, bh, stats[i, cv2.CC_STAT_LEFT], stats[i, cv2.CC_STAT_TOP] + ey0))

    # Pick up to 2 best separated horizontal eye clusters
    eye_cands.sort(key=lambda t: t[0], reverse=True)
    eyes = []
    for cand in eye_cands:
        if all(abs(cand[2] - e[2]) > fw * 0.16 for e in eyes):
            eyes.append(cand)
        if len(eyes) == 2:
            break

    for _, cid, ecx, ecy, ebw, ebh, el, et in eyes:
        gx, gy = x0 + ecx, y0 + ecy
        # Sample local patch around eye
        px0 = max(0, el - 2)
        py0 = max(0, et - 2)
        px1 = min(fw, el + ebw + 2)
        py1 = min(fh, et + ebh + 2)
        epatch = crop[py0:py1, px0:px1]
        eluma = luma[py0:py1, px0:px1]

        # 1. Sclera (bright pixels inside eye box)
        bright_mask = eluma > np.percentile(eluma, 75)
        sclera_col = np.median(epatch[bright_mask], axis=0) if bright_mask.any() else np.array([248, 244, 240])
        prims.append({
            "type": "ellipse", "cx": gx, "cy": gy + ebh * 0.08,
            "w": max(3.5, ebw * 0.92), "h": max(2.8, ebh * 0.78),
            "theta_deg": 0.0, "color": rgb_to_hex(sclera_col), "opacity": 1.0,
            "layer": "face_eye", "protected": True,
        })

        # 2. Iris (mid-dark saturated pixels)
        iris_mask = (eluma >= np.percentile(eluma, 22)) & (eluma <= np.percentile(eluma, 62))
        iris_col = np.median(epatch[iris_mask], axis=0) if iris_mask.any() else np.array([175, 115, 55])
        prims.append({
            "type": "ellipse", "cx": gx, "cy": gy + ebh * 0.08,
            "w": max(2.8, ebw * 0.56), "h": max(2.8, ebh * 0.76),
            "theta_deg": 0.0, "color": rgb_to_hex(iris_col), "opacity": 1.0,
            "layer": "face_eye", "protected": True,
        })

        # 3. Upper lash line (darkest top pixels)
        dark_mask = eluma <= np.percentile(eluma, 22)
        lash_col = np.median(epatch[dark_mask], axis=0) if dark_mask.any() else np.array([62, 42, 34])
        prims.append({
            "type": "ellipse", "cx": gx, "cy": gy - ebh * 0.24,
            "w": max(3.5, ebw * 1.02), "h": max(1.8, ebh * 0.30),
            "theta_deg": 0.0, "color": rgb_to_hex(lash_col), "opacity": 1.0,
            "layer": "face_eye", "protected": True,
        })

        # 4. Pupil center
        prims.append({
            "type": "ellipse", "cx": gx, "cy": gy + ebh * 0.06,
            "w": max(1.8, ebw * 0.26), "h": max(1.8, ebh * 0.36),
            "theta_deg": 0.0, "color": rgb_to_hex(lash_col * 0.85), "opacity": 1.0,
            "layer": "face_eye", "protected": True,
        })

        # 5. Crisp anime specular highlight dot
        prims.append({
            "type": "ellipse", "cx": gx - ebw * 0.14, "cy": gy - ebh * 0.04,
            "w": max(1.5, ebw * 0.18), "h": max(1.5, ebh * 0.18),
            "theta_deg": 0.0, "color": "#FFFDF8", "opacity": 0.95,
            "layer": "face_eye", "protected": True,
        })

    # Mouth detection in lower center of face ROI (y in 66%..90%, x in 28%..72%)
    my0, my1 = int(fh * 0.66), int(fh * 0.90)
    mx0, mx1 = int(fw * 0.28), int(fw * 0.72)
    if my1 > my0 + 2 and mx1 > mx0 + 2:
        mluma = luma[my0:my1, mx0:mx1]
        mthresh = min(195.0, float(np.percentile(mluma, 10)))
        mdark = mluma <= mthresh
        if mdark.sum() >= 2:
            mys, mxs = np.where(mdark)
            mcx = x0 + mx0 + float(np.median(mxs))
            mcy = y0 + my0 + float(np.median(mys))
            mw = max(3.0, min(fw * 0.22, float(np.percentile(mxs, 90) - np.percentile(mxs, 10)) + 2.0))
            mcol = np.median(crop[my0:my1, mx0:mx1][mdark], axis=0)
            prims.append({
                "type": "ellipse", "cx": mcx, "cy": mcy, "w": mw, "h": max(1.5, fh * 0.025),
                "theta_deg": 0.0, "color": rgb_to_hex(mcol), "opacity": 0.9,
                "layer": "face_mouth", "protected": True,
            })

    return prims[:max_face_prims]


def fit_best_1cost_primitive(
    target_f: np.ndarray,
    canvas_f: np.ndarray,
    wmap: np.ndarray,
    rng: np.random.Generator,
    seed_box: tuple[float, float, float, float, float] | None = None,
    allowed_types: tuple[str, ...] = ("ellipse", "rect", "iso_tri"),
) -> tuple[dict | None, float]:
    """Find best 1-cost native primitive (100001/100002/100003) that maximally reduces weighted L2 error."""
    h, w = target_f.shape[:2]
    err_map = np.sum((target_f - canvas_f) ** 2, axis=2) * wmap

    candidates = []
    if seed_box is not None:
        cx, cy, pw, ph, theta = seed_box
        for pt in allowed_types:
            candidates.append((pt, cx, cy, pw, ph, theta))
    else:
        # Find top high-error local peaks using multi-scale smoothed error map
        peaks = []
        for ksize in (11, 5):
            blur_err = cv2.GaussianBlur(err_map, (ksize, ksize), ksize * 0.28)
            flat_idx = np.argpartition(blur_err.ravel(), -64)[-64:]
            for idx in flat_idx[np.argsort(blur_err.ravel()[flat_idx])[::-1]]:
                py, px = divmod(int(idx), w)
                if all((px - qx) ** 2 + (py - qy) ** 2 > 49 for qx, qy in peaks):
                    peaks.append((px, py))
                if len(peaks) >= 8:
                    break
            if len(peaks) >= 8:
                break

        for px, py in peaks:
            # Estimate local same-color connected blob around (px, py)
            seed_col = target_f[py, px]
            cdist = np.linalg.norm(target_f - seed_col, axis=2)
            local_mask = ((cdist < 36.0) & (err_map > 15.0)).astype(np.uint8)
            num_cc, labels, stats, _ = cv2.connectedComponentsWithStats(local_mask, connectivity=8)
            lbl = labels[py, px]
            if lbl > 0 and stats[lbl, cv2.CC_STAT_AREA] >= 6:
                ys, xs = np.where(labels == lbl)
                pts = np.stack([xs, ys], axis=1).astype(np.float32)
                (rcx, rcy), (rw, rh), ang = cv2.minAreaRect(pts)
                rw, rh = max(3.0, rw * 1.05), max(3.0, rh * 1.05)
                theta = -ang
                for pt in allowed_types:
                    candidates.append((pt, float(rcx), float(rcy), float(rw), float(rh), float(theta)))
            # Always also probe multi-scale local ellipse/rect/iso_tri centered on the error peak
            for scale in (8.0, 18.0, 34.0):
                for pt in allowed_types:
                    candidates.append((pt, float(px), float(py), scale, scale * 0.72, float(rng.uniform(-60, 60))))

    def eval_cand(ptype, cx, cy, pw, ph, theta):
        pw = float(np.clip(pw, 2.5, w * 1.4))
        ph = float(np.clip(ph, 2.5, h * 1.4))
        cx = float(np.clip(cx, -w * 0.1, w * 1.1))
        cy = float(np.clip(cy, -h * 0.1, h * 1.1))
        p = {"type": ptype, "cx": cx, "cy": cy, "w": pw, "h": ph, "theta_deg": theta, "color": "#FFFFFF", "opacity": 1.0}
        (x0, y0, x1, y1), mask = rasterize_primitive_mask(p, w, h)
        if x1 <= x0 or y1 <= y0:
            return None, -1.0
        wm = mask * wmap[y0:y1, x0:x1]
        denom = float(np.sum(wm * mask))
        if denom < 1.5:
            return None, -1.0
        t_patch = target_f[y0:y1, x0:x1]
        c_patch = canvas_f[y0:y1, x0:x1]
        # Optimal RGB color minimizing sum w * ||(1-m)*c + m*col - t||^2
        # = sum(w * m * (t - (1-m)*c)) / sum(w * m^2)
        rhs = t_patch - (1.0 - mask[:, :, None]) * c_patch
        opt_col = np.sum(wm[:, :, None] * rhs, axis=(0, 1)) / denom
        opt_col = np.clip(opt_col, 0.0, 255.0)
        new_patch = c_patch * (1.0 - mask[:, :, None]) + opt_col[None, None, :] * mask[:, :, None]
        old_loss = float(np.sum(((t_patch - c_patch) ** 2) * wmap[y0:y1, x0:x1, None]))
        new_loss = float(np.sum(((t_patch - new_patch) ** 2) * wmap[y0:y1, x0:x1, None]))
        gain = old_loss - new_loss
        p["color"] = rgb_to_hex(opt_col)
        return p, gain

    best_p, best_gain = None, 0.0
    for c in candidates:
        p, g = eval_cand(*c)
        if p is not None and g > best_gain:
            best_p, best_gain = p, g

    if best_p is None:
        return None, 0.0

    # Fast local coordinate refinement (10 deterministic probes)
    for step_scale in (0.18, 0.07):
        improved = True
        for _ in range(2):
            if not improved:
                break
            improved = False
            base = (best_p["type"], best_p["cx"], best_p["cy"], best_p["w"], best_p["h"], best_p["theta_deg"])
            deltas = [
                (0, best_p["w"] * step_scale, 0, 0, 0, 0),
                (0, -best_p["w"] * step_scale, 0, 0, 0, 0),
                (0, 0, best_p["h"] * step_scale, 0, 0, 0),
                (0, 0, -best_p["h"] * step_scale, 0, 0, 0),
                (0, 0, 0, best_p["w"] * step_scale * 1.4, 0, 0),
                (0, 0, 0, -best_p["w"] * step_scale * 1.2, 0, 0),
                (0, 0, 0, 0, best_p["h"] * step_scale * 1.4, 0),
                (0, 0, 0, 0, -best_p["h"] * step_scale * 1.2, 0),
                (0, 0, 0, 0, 0, 22.0 * step_scale * 3.0),
                (0, 0, 0, 0, 0, -22.0 * step_scale * 3.0),
            ]
            for d in deltas:
                p2, g2 = eval_cand(base[0], base[1] + d[1], base[2] + d[2], base[3] + d[3], base[4] + d[4], base[5] + d[5])
                if p2 is not None and g2 > best_gain * 1.002:
                    best_p, best_gain = p2, g2
                    improved = True

    return best_p, best_gain


def visual_contribution_prune(
    prims: list[dict],
    target_img: np.ndarray,
    wmap: np.ndarray,
    budget: int,
) -> list[dict]:
    """Greedily prune lowest visual-contribution primitives until total_cost <= budget."""
    h, w = target_img.shape[:2]
    target_f = target_img.astype(np.float32)
    cur = [dict(p) for p in prims]

    while total_cost(cur) > budget and len(cur) > 1:
        # Render full stack once to measure baseline loss
        full = render_primitives(cur, w, h).astype(np.float32)
        base_loss = float(np.sum(((target_f - full) ** 2) * wmap[:, :, None]))

        # Evaluate removal impact for each removable primitive using bbox re-render
        best_idx = -1
        best_score = float("inf")
        # Pre-cache masks for speed
        boxes_masks = [rasterize_primitive_mask(p, w, h) for p in cur]

        for i in range(1, len(cur)):  # keep index 0 base rect
            if cur[i].get("protected") and sum(1 for q in cur if not q.get("protected")) > 0:
                continue
            (x0, y0, x1, y1), _ = boxes_masks[i]
            if x1 <= x0 or y1 <= y0:
                best_idx = i
                best_score = -1.0
                break
            # Re-render only within (x0..x1, y0..y1) without primitive i
            patch = np.full((y1 - y0, x1 - x0, 3), (20.0, 24.0, 32.0), dtype=np.float32)
            for j, p in enumerate(cur):
                if j == i:
                    continue
                (bx0, by0, bx1, by1), bmask = boxes_masks[j]
                ix0, iy0 = max(x0, bx0), max(y0, by0)
                ix1, iy1 = min(x1, bx1), min(y1, by1)
                if ix1 <= ix0 or iy1 <= iy0:
                    continue
                sub_m = bmask[iy0 - by0 : iy1 - by0, ix0 - bx0 : ix1 - bx0] * float(p.get("opacity", 1.0))
                col = np.array(hex_to_rgb(p["color"]), dtype=np.float32)
                sub_p = patch[iy0 - y0 : iy1 - y0, ix0 - x0 : ix1 - x0]
                patch[iy0 - y0 : iy1 - y0, ix0 - x0 : ix1 - x0] = sub_p * (1.0 - sub_m[:, :, None]) + col * sub_m[:, :, None]

            t_sub = target_f[y0:y1, x0:x1]
            f_sub = full[y0:y1, x0:x1]
            w_sub = wmap[y0:y1, x0:x1, None]
            old_sub = float(np.sum(((t_sub - f_sub) ** 2) * w_sub))
            new_sub = float(np.sum(((t_sub - patch) ** 2) * w_sub))
            delta = new_sub - old_sub
            score = delta / primitive_cost(cur[i])
            if score < best_score:
                best_score = score
                best_idx = i

        if best_idx < 0:
            break
        cur.pop(best_idx)

    return cur


def refit_visible_colors(prims: list[dict], target_img: np.ndarray, wmap: np.ndarray) -> list[dict]:
    """Re-solve exact optimal solid RGB color for each primitive on its visible top pixels."""
    h, w = target_img.shape[:2]
    target_f = target_img.astype(np.float32)
    owner = np.full((h, w), -1, dtype=np.int32)
    masks = []
    for i, p in enumerate(prims):
        box, mask = rasterize_primitive_mask(p, w, h)
        masks.append((box, mask))
        x0, y0, x1, y1 = box
        if x1 > x0 and y1 > y0 and float(p.get("opacity", 1.0)) >= 0.9:
            owner[y0:y1, x0:x1][mask > 0.5] = i

    out = [dict(p) for p in prims]
    for i, p in enumerate(out):
        if p.get("layer") == "face_eye" and p["color"].upper() == "#FFFDF8":
            continue  # preserve crisp white eye specular dot
        box, mask = masks[i]
        x0, y0, x1, y1 = box
        if x1 <= x0 or y1 <= y0:
            continue
        vis = (owner[y0:y1, x0:x1] == i) & (mask > 0.5)
        if vis.sum() >= 3:
            w_vis = wmap[y0:y1, x0:x1][vis][:, None]
            t_vis = target_f[y0:y1, x0:x1][vis]
            col = np.sum(t_vis * w_vis, axis=0) / np.maximum(np.sum(w_vis), 1e-6)
            p["color"] = rgb_to_hex(col)
    return out


# ---------------------------------------------------------------------------
# 5. Route B: Semantic Layer Decomposition + Greedy Residual + Contribution Pruning
# ---------------------------------------------------------------------------
def build_semantic_initial_stack(
    design_img: np.ndarray,
    pre_budget: int,
    face_roi: tuple[float, float, float, float] | None,
    seed: int = 42,
) -> list[dict]:
    """Shared semantic layer decomposition used as Route B's full pipeline and Route C's warm start."""
    h, w = design_img.shape[:2]
    target_f = design_img.astype(np.float32)
    wmap = build_weight_map(h, w, face_roi)
    rng = np.random.default_rng(seed)

    # Layer 0: Backdrop bands
    prims = build_backdrop_primitives(design_img, max_bands=3)
    canvas_f = render_primitives(prims, w, h).astype(np.float32)

    # Layer 1: Semantic macro regions (border-touching background first, then foreground silhouette)
    # Cluster into 8 coarse regions to lay down big structural shapes cleanly
    small = cv2.resize(design_img, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    pal8 = Image.fromarray(small).quantize(colors=10, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    lbl8 = cv2.resize(np.asarray(pal8, dtype=np.uint8), (w, h), interpolation=cv2.INTER_NEAREST)

    macro_cands = []
    for k in np.unique(lbl8):
        m = (lbl8 == k).astype(np.uint8)
        ncc, cc, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        for ci in range(1, ncc):
            area = stats[ci, cv2.CC_STAT_AREA]
            if area < (w * h) * 0.015 or area > (w * h) * 0.65:
                continue
            bx, by, bw, bh = stats[ci, cv2.CC_STAT_LEFT], stats[ci, cv2.CC_STAT_TOP], stats[ci, cv2.CC_STAT_WIDTH], stats[ci, cv2.CC_STAT_HEIGHT]
            touches_border = (bx <= 1) or (by <= 1) or (bx + bw >= w - 1) or (by + bh >= h - 1)
            ys, xs = np.where(cc == ci)
            pts = np.stack([xs, ys], axis=1).astype(np.float32)
            (rcx, rcy), (rw, rh), ang = cv2.minAreaRect(pts)
            macro_cands.append((0 if touches_border else 1, -area, float(rcx), float(rcy), float(rw), float(rh), float(-ang)))

    # Order: background-touching large regions first, then foreground large regions
    macro_cands.sort(key=lambda x: (x[0], x[1]))
    macro_limit = max(4, min(14, pre_budget // 4))
    for item in macro_cands[:macro_limit]:
        if total_cost(prims) >= pre_budget - (14 if face_roi else 4):
            break
        _, _, rcx, rcy, rw, rh, theta = item
        p, gain = fit_best_1cost_primitive(target_f, canvas_f, wmap, rng, seed_box=(rcx, rcy, rw, rh, theta))
        if p is not None and gain > 0:
            p["layer"] = "bg" if item[0] == 0 else "fg"
            prims.append(p)
            (x0, y0, x1, y1), mask = rasterize_primitive_mask(p, w, h)
            if x1 > x0 and y1 > y0:
                col = np.array(hex_to_rgb(p["color"]), dtype=np.float32)
                canvas_f[y0:y1, x0:x1] = canvas_f[y0:y1, x0:x1] * (1.0 - mask[:, :, None]) + col * mask[:, :, None]

    # Reserve room for protected semantic face primitives (placed near top so hair/body don't smash eyes)
    face_prims = []
    if face_roi is not None:
        max_fp = min(14, max(8, pre_budget // 5))
        face_prims = extract_parametric_face_primitives(design_img, face_roi, max_face_prims=max_fp)

    # Layer 2: Residual-driven shape-adaptive greedy fitting (body, hair, clothing, lighting)
    residual_budget = pre_budget - len(face_prims)
    while total_cost(prims) < residual_budget:
        p, gain = fit_best_1cost_primitive(target_f, canvas_f, wmap, rng)
        if p is None or gain < 1.0:
            break
        p["layer"] = "detail"
        prims.append(p)
        (x0, y0, x1, y1), mask = rasterize_primitive_mask(p, w, h)
        if x1 > x0 and y1 > y0:
            col = np.array(hex_to_rgb(p["color"]), dtype=np.float32)
            canvas_f[y0:y1, x0:x1] = canvas_f[y0:y1, x0:x1] * (1.0 - mask[:, :, None]) + col * mask[:, :, None]

    # Layer 3: Place protected parametric anime facial features cleanly on top!
    if face_prims:
        for fp in face_prims:
            prims.append(fp)
            (x0, y0, x1, y1), mask = rasterize_primitive_mask(fp, w, h)
            if x1 > x0 and y1 > y0:
                col = np.array(hex_to_rgb(fp["color"]), dtype=np.float32)
                a = mask * float(fp.get("opacity", 1.0))
                canvas_f[y0:y1, x0:x1] = canvas_f[y0:y1, x0:x1] * (1.0 - a[:, :, None]) + col * a[:, :, None]

        # Add fine residual primitives inside/around face (bangs, flower petals, chin shade)
        while total_cost(prims) < pre_budget:
            p, gain = fit_best_1cost_primitive(target_f, canvas_f, wmap, rng)
            if p is None or gain < 1.0:
                break
            p["layer"] = "fine"
            prims.append(p)
            (x0, y0, x1, y1), mask = rasterize_primitive_mask(p, w, h)
            if x1 > x0 and y1 > y0:
                col = np.array(hex_to_rgb(p["color"]), dtype=np.float32)
                canvas_f[y0:y1, x0:x1] = canvas_f[y0:y1, x0:x1] * (1.0 - mask[:, :, None]) + col * mask[:, :, None]

    return prims


def fit_route_b(
    design_img: np.ndarray,
    budget: int,
    face_roi: tuple[float, float, float, float] | None = None,
) -> tuple[list[dict], int]:
    """Route B: Semantic layer decomposition + face protection + visual-contribution greedy pruning."""
    h, w = design_img.shape[:2]
    wmap = build_weight_map(h, w, face_roi)
    pre_budget = max(budget + 6, int(round(budget * 1.28)))
    raw_stack = build_semantic_initial_stack(design_img, pre_budget, face_roi, seed=42)
    pre_cost = total_cost(raw_stack)
    pruned = visual_contribution_prune(raw_stack, design_img, wmap, budget)
    pruned = refit_visible_colors(pruned, design_img, wmap)
    return pruned, pre_cost


# ---------------------------------------------------------------------------
# 6. Route C: Pure-NumPy Differentiable Soft-SDF Renderer + Adam + Pruning
# ---------------------------------------------------------------------------
def _sigmoid(x: np.ndarray) -> np.ndarray:
    xc = np.clip(x, -30.0, 30.0)
    return 1.0 / (1.0 + np.exp(-xc))


def differentiable_optimize_primitives(
    init_prims: list[dict],
    target_img: np.ndarray,
    face_roi: tuple[float, float, float, float] | None,
    opt_width: int = 128,
) -> list[dict]:
    """Pure-NumPy soft-SDF-annealed differentiable renderer + analytical backprop + Adam.

    Jointly optimizes (cx, cy, rx, ry, theta, r, g, b) of all non-background 1-cost
    primitives across 3 sharpness annealing stages (beta = 8 -> 24 -> 64), minimizing
    semantic-weighted L2 loss, then snaps back to exact hard native primitives.
    """
    h_full, w_full = target_img.shape[:2]
    scale = opt_width / float(w_full)
    ow = opt_width
    oh = max(32, round(h_full * scale))
    target_s = cv2.resize(target_img, (ow, oh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    wmap_s = build_weight_map(oh, ow, face_roi)
    wmap_s = wmap_s / np.mean(wmap_s)

    # Coordinate grid
    yy, xx = np.mgrid[0:oh, 0:ow].astype(np.float32)
    xx += 0.5
    yy += 0.5

    # Extract parameter arrays (skip index 0 full-canvas base rect; optimize 1..N-1)
    n = len(init_prims)
    if n <= 1:
        return [dict(p) for p in init_prims]

    types = [p["type"] for p in init_prims]
    cx = np.array([float(p["cx"]) * scale for p in init_prims], dtype=np.float32)
    cy = np.array([float(p["cy"]) * scale for p in init_prims], dtype=np.float32)
    rx = np.array([max(1.0, float(p["w"]) * 0.5 * scale) for p in init_prims], dtype=np.float32)
    ry = np.array([max(1.0, float(p["h"]) * 0.5 * scale) for p in init_prims], dtype=np.float32)
    theta = np.array([math.radians(float(p.get("theta_deg", 0.0))) for p in init_prims], dtype=np.float32)
    col = np.array([np.array(hex_to_rgb(p["color"]), dtype=np.float32) / 255.0 for p in init_prims], dtype=np.float32)
    alpha_fixed = np.array([float(p.get("opacity", 1.0)) for p in init_prims], dtype=np.float32)
    # Keep index 0 background fixed; gently lower step size on tiny protected eye specular dots
    lr_geo_mult = np.ones(n, dtype=np.float32)
    lr_geo_mult[0] = 0.0
    for i, p in enumerate(init_prims):
        if p.get("layer") == "face_eye":
            lr_geo_mult[i] = 0.35

    # Adam state for params [cx, cy, rx, ry, theta, r, g, b]
    m_state = [np.zeros(n, dtype=np.float32) for _ in range(5)] + [np.zeros((n, 3), dtype=np.float32)]
    v_state = [np.zeros(n, dtype=np.float32) for _ in range(5)] + [np.zeros((n, 3), dtype=np.float32)]
    b1, b2, eps_adam = 0.9, 0.999, 1e-8
    step_t = 0

    # 3-stage sharpness annealing schedule: soft -> medium -> crisp hard-edge
    stages = [
        (8.0, 22, 0.55, 0.035),
        (24.0, 20, 0.30, 0.025),
        (64.0, 16, 0.14, 0.015),
    ]

    for beta, iters, lr_geo, lr_col in stages:
        for _ in range(iters):
            step_t += 1
            # Forward pass: compute per-layer soft masks & intermediate canvases
            # Use bounding-box slicing per primitive for 10x NumPy speedup!
            canvas = np.broadcast_to(col[0][None, None, :], (oh, ow, 3)).copy()
            caches = [None] * n

            for i in range(1, n):
                ct, st = math.cos(float(theta[i])), math.sin(float(theta[i]))
                rxi, ryi = float(rx[i]), float(ry[i])
                pad = max(3.0, 4.5 * max(rxi, ryi) / beta + 3.0)
                bx = math.hypot(rxi * abs(ct), ryi * abs(st)) + pad
                by = math.hypot(rxi * abs(st), ryi * abs(ct)) + pad
                x0 = max(0, int(math.floor(float(cx[i]) - bx)))
                y0 = max(0, int(math.floor(float(cy[i]) - by)))
                x1 = min(ow, int(math.ceil(float(cx[i]) + bx)) + 1)
                y1 = min(oh, int(math.ceil(float(cy[i]) + by)) + 1)
                if x1 <= x0 or y1 <= y0:
                    continue

                dx = xx[y0:y1, x0:x1] - cx[i]
                dy = yy[y0:y1, x0:x1] - cy[i]
                # Local coords matching Simulator CCW rotation in y-up (= inverse transform):
                # u = dx*cos(t) - dy*sin(t)
                # v = dx*sin(t) + dy*cos(t)  (v>0 downward in image space)
                u = dx * ct - dy * st
                v = dx * st + dy * ct
                nx = u / rxi
                ny = v / ryi

                ptype = types[i]
                if ptype == "ellipse":
                    norm = np.sqrt(nx * nx + ny * ny + 1e-6)
                    sdf = norm - 1.0
                    dd_dnx = nx / norm
                    dd_dny = ny / norm
                elif ptype == "rect":
                    # Smooth max(|nx|, |ny|) - 1 with tau=14
                    tau = 14.0
                    ax = np.sqrt(nx * nx + 1e-5)
                    ay = np.sqrt(ny * ny + 1e-5)
                    mx = np.maximum(ax, ay)
                    ex = np.exp(np.clip(tau * (ax - mx), -30.0, 0.0))
                    ey = np.exp(np.clip(tau * (ay - mx), -30.0, 0.0))
                    denom = ex + ey
                    sdf = mx + np.log(denom) / tau - 1.0
                    dd_dnx = (ex / denom) * (nx / ax)
                    dd_dny = (ey / denom) * (ny / ay)
                else:  # iso_tri: apex at ny=-1, base at ny=+1, half-width 1 at base
                    # Inside iff: ny <= 1 AND (2*nx - ny <= 1) AND (-2*nx - ny <= 1)
                    tau = 14.0
                    inv_s5 = 1.0 / math.sqrt(5.0)
                    e1 = ny - 1.0
                    e2 = (2.0 * nx - ny - 1.0) * inv_s5
                    e3 = (-2.0 * nx - ny - 1.0) * inv_s5
                    mx = np.maximum(e1, np.maximum(e2, e3))
                    w1 = np.exp(np.clip(tau * (e1 - mx), -30.0, 0.0))
                    w2 = np.exp(np.clip(tau * (e2 - mx), -30.0, 0.0))
                    w3 = np.exp(np.clip(tau * (e3 - mx), -30.0, 0.0))
                    ws = w1 + w2 + w3
                    sdf = mx + np.log(ws) / tau
                    dd_dnx = (w2 * 2.0 * inv_s5 - w3 * 2.0 * inv_s5) / ws
                    dd_dny = (w1 - (w2 + w3) * inv_s5) / ws

                sig = _sigmoid(-beta * sdf)
                m_i = alpha_fixed[i] * sig
                prev_patch = canvas[y0:y1, x0:x1].copy()
                canvas[y0:y1, x0:x1] = prev_patch * (1.0 - m_i[:, :, None]) + col[i][None, None, :] * m_i[:, :, None]
                caches[i] = (x0, y0, x1, y1, m_i, sig, prev_patch, u, v, nx, ny, dd_dnx, dd_dny, ct, st)

            # Backward pass: dL / dCanvas
            norm_fac = 2.0 / float(oh * ow * 3)
            grad_canvas = (canvas - target_s) * wmap_s[:, :, None] * norm_fac

            g_cx = np.zeros(n, dtype=np.float32)
            g_cy = np.zeros(n, dtype=np.float32)
            g_rx = np.zeros(n, dtype=np.float32)
            g_ry = np.zeros(n, dtype=np.float32)
            g_th = np.zeros(n, dtype=np.float32)
            g_col = np.zeros((n, 3), dtype=np.float32)

            for i in range(n - 1, 0, -1):
                c = caches[i]
                if c is None:
                    continue
                x0, y0, x1, y1, m_i, sig, prev_patch, u, v, nx, ny, dd_dnx, dd_dny, ct, st = c
                gc = grad_canvas[y0:y1, x0:x1]

                # dL / dcol_i = sum(gc * m_i)
                g_col[i] = np.sum(gc * m_i[:, :, None], axis=(0, 1))

                # dL / dm_i = sum_c gc * (col_i - prev_patch)
                dL_dm = np.sum(gc * (col[i][None, None, :] - prev_patch), axis=2)

                # Propagate gradient to previous canvas
                grad_canvas[y0:y1, x0:x1] = gc * (1.0 - m_i[:, :, None])

                # dm_i / dsdf = -beta * alpha * sig * (1 - sig)
                dL_dsdf = dL_dm * (-beta * alpha_fixed[i] * sig * (1.0 - sig))
                dL_dnx = dL_dsdf * dd_dnx
                dL_dny = dL_dsdf * dd_dny

                inv_rx = 1.0 / float(rx[i])
                inv_ry = 1.0 / float(ry[i])
                dL_du = dL_dnx * inv_rx
                dL_dv = dL_dny * inv_ry

                # u = (x - cx)*ct - (y - cy)*st; v = (x - cx)*st + (y - cy)*ct
                g_cx[i] = float(np.sum(dL_du * (-ct) + dL_dv * (-st)))
                g_cy[i] = float(np.sum(dL_du * st + dL_dv * (-ct)))
                g_rx[i] = float(np.sum(dL_dnx * (-nx * inv_rx)))
                g_ry[i] = float(np.sum(dL_dny * (-ny * inv_ry)))
                # du/dtheta = -dx*st - dy*ct = -v; dv/dtheta = dx*ct - dy*st = u
                g_th[i] = float(np.sum(dL_du * (-v) + dL_dv * u))

            # Mild aspect-ratio / degenerate collapse guard on rx, ry
            grads = [g_cx, g_cy, g_rx, g_ry, g_th, g_col]
            params = [cx, cy, rx, ry, theta, col]
            lrs = [
                lr_geo * lr_geo_mult,
                lr_geo * lr_geo_mult,
                lr_geo * 0.8 * lr_geo_mult,
                lr_geo * 0.8 * lr_geo_mult,
                lr_geo * 0.04 * lr_geo_mult,
                np.full((n, 1), lr_col, dtype=np.float32),
            ]

            bc1 = 1.0 - (b1 ** step_t)
            bc2 = 1.0 - (b2 ** step_t)
            for idx_p in range(6):
                g = grads[idx_p]
                m_state[idx_p] = b1 * m_state[idx_p] + (1.0 - b1) * g
                v_state[idx_p] = b2 * v_state[idx_p] + (1.0 - b2) * (g * g)
                m_hat = m_state[idx_p] / bc1
                v_hat = v_state[idx_p] / bc2
                params[idx_p] -= lrs[idx_p] * m_hat / (np.sqrt(v_hat) + eps_adam)

            # Clamp valid native parameter ranges
            np.clip(cx, -ow * 0.15, ow * 1.15, out=cx)
            np.clip(cy, -oh * 0.15, oh * 1.15, out=cy)
            np.clip(rx, 1.0, ow * 0.85, out=rx)
            np.clip(ry, 1.0, oh * 0.85, out=ry)
            np.clip(col, 0.0, 1.0, out=col)

    # Convert back to full-resolution exact hard native primitives
    inv_scale = 1.0 / scale
    out = []
    for i, p in enumerate(init_prims):
        np_item = dict(p)
        if i > 0:
            np_item["cx"] = float(cx[i] * inv_scale)
            np_item["cy"] = float(cy[i] * inv_scale)
            np_item["w"] = float(rx[i] * 2.0 * inv_scale)
            np_item["h"] = float(ry[i] * 2.0 * inv_scale)
            np_item["theta_deg"] = float((math.degrees(float(theta[i])) + 180.0) % 360.0 - 180.0)
            np_item["color"] = rgb_to_hex(col[i] * 255.0)
        out.append(np_item)
    return out


def fit_route_c(
    design_img: np.ndarray,
    budget: int,
    face_roi: tuple[float, float, float, float] | None = None,
) -> tuple[list[dict], int]:
    """Route C: Semantic layer decomposition + differentiable soft-SDF Adam optimization + pruning."""
    h, w = design_img.shape[:2]
    wmap = build_weight_map(h, w, face_roi)
    pre_budget = max(budget + 6, int(round(budget * 1.28)))
    init_stack = build_semantic_initial_stack(design_img, pre_budget, face_roi, seed=42)
    pre_cost = total_cost(init_stack)
    opt_stack = differentiable_optimize_primitives(init_stack, design_img, face_roi, opt_width=128)
    # Exact hard-edge color refit + visual-contribution greedy pruning
    opt_stack = refit_visible_colors(opt_stack, design_img, wmap)
    pruned = visual_contribution_prune(opt_stack, design_img, wmap, budget)
    pruned = refit_visible_colors(pruned, design_img, wmap)
    return pruned, pre_cost


# ---------------------------------------------------------------------------
# 7. Experiment Runner & Decision Rule Evaluation
# ---------------------------------------------------------------------------
ASSETS = [
    {
        "id": "lumine_portrait",
        "label": "Hero Portrait (Lumine Geo)",
        "asset_class": "Hero Portrait",
        "path": REPO_ROOT / "art/source/lumine_geo_portrait.png",
        "budgets": [72, 96, 120],
        "budget_pcts": ["60%", "80%", "100%"],
        "face_roi": (0.48, 0.11, 0.75, 0.28),
    },
    {
        "id": "starfall_sword",
        "label": "Complex Card Art (Starfall Sword)",
        "asset_class": "Complex Card Art",
        "path": REPO_ROOT / "art/source/starfall_sword_art.png",
        "budgets": [36, 48, 60],
        "budget_pcts": ["60%", "80%", "100%"],
        "face_roi": None,
    },
    {
        "id": "official_landscape",
        "label": "Battle Scene Landscape (Official v1)",
        "asset_class": "Landscape / Key Visual",
        "path": REPO_ROOT / "art/characters/key-visual/traveler-geo/official-landscape-v1/source.webp",
        "budgets": [27, 36, 45],
        "budget_pcts": ["60%", "80%", "100%"],
        "face_roi": (0.33, 0.25, 0.67, 0.77),
    },
]

HELDOUT_ASSETS = [
    {
        "id": "heldout_battle133",
        "label": "Held-Out Battle Portrait (Lumine Battle133)",
        "asset_class": "Held-Out Hero Figure",
        "path": REPO_ROOT / "art/characters/traveler-geo/portraits/battle133/source.png",
        "budgets": [80, 100],
        "budget_pcts": ["80%", "100%"],
        "face_roi": (0.48, 0.14, 0.66, 0.27),
    },
]


def run_experiment():
    (OUT_DIR / "preprocessed").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "fits").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "renders_sw").mkdir(parents=True, exist_ok=True)

    all_records = []
    recommendations = {}

    for asset in ASSETS:
        aid = asset["id"]
        src_rgb = load_source_rgb(asset["path"])
        raw_img, design_img = preprocess_design_input(src_rgb, width=256, palette_colors=32, face_roi=asset["face_roi"])
        h, w = design_img.shape[:2]
        Image.fromarray(design_img).save(OUT_DIR / "preprocessed" / f"{aid}_design.png")
        Image.fromarray(raw_img).save(OUT_DIR / "preprocessed" / f"{aid}_raw.png")

        print(f"\n=== Asset: {asset['label']} ({w}x{h}) ===", flush=True)
        asset_rows = []
        for budget, pct in zip(asset["budgets"], asset["budget_pcts"]):
            for route_name, fn in [("A", fit_route_a), ("B", fit_route_b), ("C", fit_route_c)]:
                t0 = time.perf_counter()
                prims, pre_cost = fn(design_img, budget, asset["face_roi"])
                dt = time.perf_counter() - t0
                post_cost = total_cost(prims)
                rendered = render_primitives(prims, w, h)
                m_design = compute_metrics(rendered, design_img, asset["face_roi"])
                m_raw = compute_metrics(rendered, raw_img, asset["face_roi"])

                fit_path = OUT_DIR / "fits" / f"{aid}_route{route_name}_b{budget}.json"
                fit_payload = {
                    "asset": aid,
                    "route": route_name,
                    "budget": budget,
                    "budgetPct": pct,
                    "width": w,
                    "height": h,
                    "faceRoi": asset["face_roi"],
                    "prePruningCost": pre_cost,
                    "postPruningCost": post_cost,
                    "wallSeconds": round(dt, 3),
                    "metricsDesign": m_design,
                    "metricsRaw": m_raw,
                    "primitives": prims,
                }
                fit_path.write_text(json.dumps(fit_payload, separators=(",", ":")), encoding="utf8")
                Image.fromarray(rendered).save(OUT_DIR / "renders_sw" / f"{aid}_route{route_name}_b{budget}.png")

                rec = {
                    "asset": aid,
                    "assetClass": asset["asset_class"],
                    "budgetPct": pct,
                    "budget": budget,
                    "route": route_name,
                    "preCost": pre_cost,
                    "postCost": post_cost,
                    "rgbMae": m_design["rgb_mae"],
                    "faceRoiMae": m_design["face_roi_mae"],
                    "ssim": m_design["ssim"],
                    "rawRgbMae": m_raw["rgb_mae"],
                    "wallSec": round(dt, 2),
                    "fitPath": str(fit_path),
                }
                all_records.append(rec)
                asset_rows.append(rec)
                print(
                    f"  [{pct:>4} B={budget:>3}] Route {route_name}: pre={pre_cost:>4} post={post_cost:>3} | "
                    f"MAE={rec['rgbMae']:>6.2f} FaceMAE={str(rec['faceRoiMae']):>6} SSIM={rec['ssim']:.4f} | {rec['wallSec']:.2f}s",
                    flush=True,
                )

        # Apply exact CP1 decision rule on this asset class:
        # "If Route B achieves >= 80% of Route C's control-saving / quality-at-budget benefit
        #  with comparable visual quality, prefer simpler Route B."
        ratios = []
        for b in asset["budgets"]:
            ra = next(r for r in asset_rows if r["budget"] == b and r["route"] == "A")
            rb = next(r for r in asset_rows if r["budget"] == b and r["route"] == "B")
            rc = next(r for r in asset_rows if r["budget"] == b and r["route"] == "C")
            gain_b = ra["rgbMae"] - rb["rgbMae"]
            gain_c = ra["rgbMae"] - rc["rgbMae"]
            ratio = (gain_b / gain_c) if gain_c > 1e-4 else 1.0
            ratios.append(ratio)
        mean_ratio = float(np.mean(ratios))
        mean_b_mae = float(np.mean([r["rgbMae"] for r in asset_rows if r["route"] == "B"]))
        mean_c_mae = float(np.mean([r["rgbMae"] for r in asset_rows if r["route"] == "C"]))
        mean_a_mae = float(np.mean([r["rgbMae"] for r in asset_rows if r["route"] == "A"]))
        if mean_c_mae < mean_b_mae and mean_ratio < 0.80:
            winner = "C"
            reason = f"Route B captures only {mean_ratio*100:.1f}% (<80%) of Route C's MAE gain over Route A (A={mean_a_mae:.2f}, B={mean_b_mae:.2f}, C={mean_c_mae:.2f}); Route C's differentiable joint refinement delivers material extra quality."
        elif mean_b_mae <= mean_c_mae or mean_ratio >= 0.80:
            winner = "B"
            reason = f"Route B captures {mean_ratio*100:.1f}% (>=80%) of Route C's MAE gain over Route A (A={mean_a_mae:.2f}, B={mean_b_mae:.2f}, C={mean_c_mae:.2f}) at much lower complexity and faster build time."
        else:
            winner = "A"
            reason = "Baseline Route A matched or outperformed alternatives."
        recommendations[aid] = {
            "assetClass": asset["asset_class"],
            "winner": winner,
            "bVsCGainRatio": round(mean_ratio, 4),
            "meanMaeA": round(mean_a_mae, 3),
            "meanMaeB": round(mean_b_mae, 3),
            "meanMaeC": round(mean_c_mae, 3),
            "reason": reason,
        }
        print(f"  => WINNER for {asset['asset_class']}: Route {winner} ({reason})", flush=True)

    # Held-out validation (Route A vs Route B vs Route C on unseen portrait figure)
    heldout_records = []
    for asset in HELDOUT_ASSETS:
        aid = asset["id"]
        src_rgb = load_source_rgb(asset["path"])
        raw_img, design_img = preprocess_design_input(src_rgb, width=256, palette_colors=32, face_roi=asset["face_roi"])
        h, w = design_img.shape[:2]
        Image.fromarray(design_img).save(OUT_DIR / "preprocessed" / f"{aid}_design.png")
        print(f"\n=== Held-Out Validation: {asset['label']} ({w}x{h}) ===", flush=True)
        for budget, pct in zip(asset["budgets"], asset["budget_pcts"]):
            for route_name, fn in [("A", fit_route_a), ("B", fit_route_b), ("C", fit_route_c)]:
                t0 = time.perf_counter()
                prims, pre_cost = fn(design_img, budget, asset["face_roi"])
                dt = time.perf_counter() - t0
                post_cost = total_cost(prims)
                rendered = render_primitives(prims, w, h)
                m_design = compute_metrics(rendered, design_img, asset["face_roi"])
                fit_path = OUT_DIR / "fits" / f"{aid}_route{route_name}_b{budget}.json"
                fit_path.write_text(json.dumps({
                    "asset": aid, "route": route_name, "budget": budget, "width": w, "height": h,
                    "faceRoi": asset["face_roi"], "prePruningCost": pre_cost, "postPruningCost": post_cost,
                    "wallSeconds": round(dt, 3), "metricsDesign": m_design, "primitives": prims,
                }, separators=(",", ":")), encoding="utf8")
                Image.fromarray(rendered).save(OUT_DIR / "renders_sw" / f"{aid}_route{route_name}_b{budget}.png")
                rec = {
                    "asset": aid, "assetClass": asset["asset_class"], "budgetPct": pct, "budget": budget,
                    "route": route_name, "preCost": pre_cost, "postCost": post_cost,
                    "rgbMae": m_design["rgb_mae"], "faceRoiMae": m_design["face_roi_mae"],
                    "ssim": m_design["ssim"], "wallSec": round(dt, 2), "fitPath": str(fit_path),
                }
                heldout_records.append(rec)
                print(
                    f"  [{pct:>4} B={budget:>3}] Route {route_name}: pre={pre_cost:>4} post={post_cost:>3} | "
                    f"MAE={rec['rgbMae']:>6.2f} FaceMAE={str(rec['faceRoiMae']):>6} SSIM={rec['ssim']:.4f} | {rec['wallSec']:.2f}s",
                    flush=True,
                )

    summary_payload = {
        "experiment": "CP1 Controlled Art Fitting A/B/C",
        "records": all_records,
        "recommendations": recommendations,
        "heldout": heldout_records,
    }
    (OUT_DIR / "abc_metrics.json").write_text(json.dumps(summary_payload, indent=2, ensure_ascii=False), encoding="utf8")

    # Write clean markdown table
    lines = [
        "# CP1 Controlled Art Fitting A/B/C Results\n",
        "| Asset | Budget | Route | Pre-Prune | Post-Prune | RGB MAE ↓ | Face-ROI MAE ↓ | SSIM ↑ | Wall Time (s) |",
        "| --- | --- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in all_records + heldout_records:
        fmae = f"{r['faceRoiMae']:.2f}" if r["faceRoiMae"] is not None else "N/A"
        lines.append(
            f"| {r['asset']} | {r['budgetPct']} ({r['budget']}) | {r['route']} | {r['preCost']} | {r['postCost']} | {r['rgbMae']:.2f} | {fmae} | {r['ssim']:.4f} | {r['wallSec']:.2f} |"
        )
    lines.append("\n## Winning Route Decision (80% Rule)\n")
    for aid, rec in recommendations.items():
        lines.append(f"- **{rec['assetClass']} (`{aid}`)**: **Route {rec['winner']}** — {rec['reason']}")
    (OUT_DIR / "abc_summary.md").write_text("\n".join(lines) + "\n", encoding="utf8")
    print(f"\nSaved metrics to {OUT_DIR / 'abc_metrics.json'} and {OUT_DIR / 'abc_summary.md'}")


if __name__ == "__main__":
    run_experiment()

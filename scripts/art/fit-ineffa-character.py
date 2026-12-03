"""Ineffa (Defect) transparent foreground extraction, native 21-column fitting & offscreen verification.

Reads approved #00FF00 greenscreen or native RGBA transparent master art,
extracts clean despilled transparent foregrounds, invokes
scripts/art/segment-lowpoly.py (--transparent and --face-roi) with single-axis
native-triangle-placement.py, compiles final 21-column runtime rows for
selection (1280x720), battle (133x133), and roster slot icon (96x96), writes
assets into art/characters/defect-ineffa/, and rasterizes 100% / 200%
verification sheets directly from the final 21-column rows.
"""
import argparse
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import tempfile

import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
ART_DIR = ROOT / 'art/characters/defect-ineffa'
DEFAULT_SELECTION_SRC = ART_DIR / 'masters/selection-master.png'
DEFAULT_BATTLE_SRC = ART_DIR / 'masters/battle-master.png'
DEFAULT_AVATAR_SRC = ART_DIR / 'masters/avatar-master.png'
DEFAULT_PREVIEW_DIR = Path(
    os.environ.get('STH_ART_PREVIEW_DIR', str(Path(tempfile.gettempdir()) / 'sth-ineffa-fit-preview'))
)


def _load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_segment_lowpoly = None


def _get_segment_lowpoly():
    global _segment_lowpoly
    if _segment_lowpoly is None:
        _segment_lowpoly = _load_module('segment_lowpoly', Path(__file__).with_name('segment-lowpoly.py'))
    return _segment_lowpoly


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fill_outside_mask(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Nearest-foreground Voronoi RGB fill for alpha==0 pixels (prevents resize halos)."""
    ys, xs = np.where(mask)
    if len(ys) == 0 or len(ys) == mask.size:
        return rgb.copy()
    _, labels = cv2.distanceTransformWithLabels(
        (~mask).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL
    )
    idx = np.clip(labels - 1, 0, len(ys) - 1)
    return rgb[ys[idx], xs[idx]]


def chroma_key_despill(image_path: Path) -> np.ndarray:
    """Extract clean RGBA foreground from #00FF00 greenscreen image with edge despill."""
    rgb = np.asarray(Image.open(image_path).convert('RGB')).astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_rb = np.maximum(r, b)
    excess = g - max_rb

    # Definite greenscreen (including enclosed cutouts between arm/torso, spearhead, legs)
    # Never touches cyan eyes/spear/orb because cyan has high B so excess is small.
    bg = ((g > 135) & (excess > 45)) | ((g > 95) & (excess > 34) & (r < 95) & (b < 95))

    # Strip 1-2px green JPEG ringing directly touching definite greenscreen
    k3 = np.ones((3, 3), dtype=np.uint8)
    for _ in range(2):
        adj = cv2.dilate(bg.astype(np.uint8), k3) > 0
        fringe = adj & (~bg) & (excess > 20) & (b < 155)
        bg = bg | fringe

    fg = ~bg

    # Remove tiny disconnected JPEG noise specks outside main components
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(fg.astype(np.uint8))
    clean_fg = np.zeros_like(fg)
    for cid in range(1, num_labels):
        if stats[cid, cv2.CC_STAT_AREA] >= 18:
            clean_fg |= (labels == cid)
    fg = clean_fg

    # Despill near-boundary foreground pixels so zero green cast remains on dark outlines or cyan glow
    k9 = np.ones((9, 9), dtype=np.uint8)
    near_bg = (cv2.dilate((~fg).astype(np.uint8), k9) > 0) & fg
    out = rgb.copy()

    # Non-cyan edge pixels: clamp G to max(R, B)
    non_cyan_spill = near_bg & (b < 150) & (g > max_rb)
    out[:, :, 1] = np.where(non_cyan_spill, np.minimum(g, max_rb), out[:, :, 1])

    # Cyan edge pixels (orb glow / spear edge): cap green excess above blue
    cyan_spill = near_bg & (b >= 150) & (g > b + 10)
    out[:, :, 1] = np.where(cyan_spill, np.minimum(g, b + 10), out[:, :, 1])

    # Subtle outer darkening cleanup where dark ink blended with bright green
    ink_fringe = (cv2.dilate((~fg).astype(np.uint8), k3) > 0) & fg & (excess > 12) & (b < 130) & (r < 120)
    out[:, :, 0] = np.where(ink_fringe, out[:, :, 0] * 0.85, out[:, :, 0])
    out[:, :, 1] = np.where(ink_fringe, np.minimum(out[:, :, 1], np.maximum(out[:, :, 0], out[:, :, 2])), out[:, :, 1])
    out[:, :, 2] = np.where(ink_fringe, out[:, :, 2] * 0.85, out[:, :, 2])

    out_u8 = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    # Build hard 255 inside, 0 outside
    alpha = np.where(fg, 255, 0).astype(np.uint8)
    # Fill alpha==0 RGB with nearest foreground RGB so Lanczos resize never bleeds dark/green
    filled_rgb = fill_outside_mask(out_u8, fg)
    rgba = np.dstack([filled_rgb, alpha])
    return rgba


def extract_foreground_rgba(image_path: Path) -> np.ndarray:
    """Extract clean foreground RGBA from either native transparent RGBA/LA PNG or #00FF00 greenscreen."""
    with Image.open(image_path) as im:
        has_native_alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
        if has_native_alpha:
            arr = np.asarray(im.convert('RGBA'))
            transparent_frac = float((arr[:, :, 3] < 250).mean())
            if transparent_frac > 0.10:
                fg = arr[:, :, 3] >= 128
                num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(fg.astype(np.uint8))
                clean_fg = np.zeros_like(fg)
                for cid in range(1, num_labels):
                    if stats[cid, cv2.CC_STAT_AREA] >= 18:
                        clean_fg |= (labels == cid)
                fg = clean_fg if clean_fg.any() else fg

                # Light edge despill on boundary pixels in case source has subtle green/matting fringe
                rgb = arr[:, :, :3].astype(np.float32)
                r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
                max_rb = np.maximum(r, b)
                k5 = np.ones((5, 5), dtype=np.uint8)
                near_bg = (cv2.dilate((~fg).astype(np.uint8), k5) > 0) & fg
                out = rgb.copy()
                non_cyan_spill = near_bg & (b < 150) & (g > max_rb + 12.0)
                out[:, :, 1] = np.where(non_cyan_spill, np.minimum(g, max_rb), out[:, :, 1])
                cyan_spill = near_bg & (b >= 150) & (g > b + 15.0)
                out[:, :, 1] = np.where(cyan_spill, np.minimum(g, b + 15.0), out[:, :, 1])

                out_u8 = np.clip(np.rint(out), 0, 255).astype(np.uint8)
                filled_rgb = fill_outside_mask(out_u8, fg)
                alpha = np.where(fg, 255, 0).astype(np.uint8)
                return np.dstack([filled_rgb, alpha])
    return chroma_key_despill(image_path)


def place_rgba_on_canvas(rgba: np.ndarray, canvas_w: int, canvas_h: int,
                         target_h: int, dst_x0: int | None = None, dst_y0: int | None = None,
                         crop_box: tuple[int, int, int, int] | None = None) -> tuple[np.ndarray, dict]:
    """Crop RGBA to foreground (or crop_box), scale cleanly without edge halo, and place on canvas."""
    if crop_box is not None:
        x0, y0, x1, y1 = crop_box
    else:
        ys, xs = np.where(rgba[:, :, 3] >= 128)
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
    sub = rgba[y0:y1, x0:x1]
    sh, sw = sub.shape[:2]
    scale = target_h / sh
    new_w = max(1, int(round(sw * scale)))
    new_h = max(1, int(round(sh * scale)))
    max_w = (canvas_w - dst_x0 - 12) if dst_x0 is not None else (canvas_w - 4)
    if max_w < 1:
        raise ValueError(f'dst_x0={dst_x0} leaves no horizontal room on canvas_w={canvas_w}')
    if new_w > max_w:
        scale = max_w / sw
        new_w = max(1, int(round(sw * scale)))
        new_h = max(1, int(round(sh * scale)))
    max_h = (canvas_h - dst_y0) if dst_y0 is not None else canvas_h
    if max_h < 1:
        raise ValueError(f'dst_y0={dst_y0} leaves no vertical room on canvas_h={canvas_h}')
    if new_h > max_h:
        scale = max_h / sh
        new_w = max(1, int(round(sw * scale)))
        new_h = max(1, int(round(sh * scale)))
    new_w = min(new_w, max_w)
    new_h = min(new_h, max_h)

    # Resize RGB (already Voronoi-extended!) and Alpha separately to guarantee zero edge fringe
    rgb_im = Image.fromarray(sub[:, :, :3], mode='RGB').resize((new_w, new_h), Image.Resampling.LANCZOS)
    a_im = Image.fromarray(sub[:, :, 3], mode='L').resize((new_w, new_h), Image.Resampling.LANCZOS)
    a_arr = np.asarray(a_im)
    mask = a_arr >= 128

    if dst_x0 is None:
        dst_x0 = (canvas_w - new_w) // 2
    if dst_y0 is None:
        dst_y0 = (canvas_h - new_h) // 2

    canvas = np.zeros((canvas_h, canvas_w, 4), dtype=np.uint8)
    canvas_rgb = np.zeros((canvas_h, canvas_w, 3), dtype=np.uint8)
    canvas_mask = np.zeros((canvas_h, canvas_w), dtype=bool)
    canvas_rgb[dst_y0:dst_y0 + new_h, dst_x0:dst_x0 + new_w] = np.asarray(rgb_im)
    canvas_mask[dst_y0:dst_y0 + new_h, dst_x0:dst_x0 + new_w] = mask
    # Extend RGB across transparent pixels of final canvas as well
    canvas[:, :, :3] = fill_outside_mask(canvas_rgb, canvas_mask)
    canvas[:, :, 3] = np.where(canvas_mask, 255, 0).astype(np.uint8)
    info = {
        'srcCrop': [x0, y0, x1, y1],
        'dstBox': [dst_x0, dst_y0, dst_x0 + new_w, dst_y0 + new_h],
        'scale': scale,
    }
    return canvas, info


def detect_face_roi(canvas_rgba: np.ndarray, upper_frac: float = 0.42) -> tuple[float, float, float, float]:
    """Detect Ineffa's face + eyes + brows box (normalized 0..1) from pale warm skin in upper body."""
    h, w = canvas_rgba.shape[:2]
    rgb = canvas_rgba[:, :, :3].astype(np.float32)
    fg = canvas_rgba[:, :, 3] >= 128
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    # Warm pale anime skin: R > G >= B-4, high luminance, low green excess
    skin = fg & (r > 215) & (g > 185) & (b > 165) & (r - b >= 12) & (r - b <= 65) & (r >= g) & (g >= b - 4)
    ys_fg, _ = np.where(fg)
    fg_top, fg_bot = int(ys_fg.min()), int(ys_fg.max())
    y_limit = fg_top + int((fg_bot - fg_top) * upper_frac)
    skin[y_limit:, :] = False
    # Pick largest connected skin component (face!)
    num, labels, stats, _ = cv2.connectedComponentsWithStats(skin.astype(np.uint8))
    best_id = max(range(1, num), key=lambda i: stats[i, cv2.CC_STAT_AREA])
    fx, fy, fw, fh = stats[best_id, :4]
    # Tight ROI focused on eyes, irises, lashes, brows, mouth, and lower bangs
    pad_x = max(5, int(fw * 0.22))
    pad_top = max(6, int(fh * 0.25))
    pad_bot = max(4, int(fh * 0.14))
    x0 = max(0, fx - pad_x) / w
    y0 = max(0, fy - pad_top) / h
    x1 = min(w, fx + fw + pad_x) / w
    y1 = min(h, fy + fh + pad_bot) / h
    return (round(float(x0), 4), round(float(y0), 4), round(float(x1), 4), round(float(y1), 4))


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _half_triangle_rows(points_ydown: list[list[float]], rgb: tuple[int, int, int],
                        w_fit: float, h_fit: float, w_out: float, h_out: float,
                        edge_bleed: float = 0.25) -> list[list[float]]:
    """Decompose an arbitrary triangle into 2 masked right-triangle rows (r[21] == 1)."""
    kx, ky = w_out / w_fit, h_out / h_fit
    pts = [[p[0] * kx - w_out / 2.0, h_out / 2.0 - p[1] * ky] for p in points_ydown]
    sides = [
        (i, math.hypot(pts[i][0] - pts[(i + 1) % 3][0], pts[i][1] - pts[(i + 1) % 3][1]))
        for i in range(3)
    ]
    edge = max(sides, key=lambda item: item[1])[0]
    b, c, a = pts[edge], pts[(edge + 1) % 3], pts[(edge + 2) % 3]
    dx, dy = c[0] - b[0], c[1] - b[1]
    denom = dx * dx + dy * dy
    if denom < 1e-10:
        return []
    t = ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / denom
    foot = [b[0] + dx * t, b[1] + dy * t]
    pad = edge_bleed * min(kx, ky)
    rows = []
    for end in (b, c):
        ux, uy = end[0] - foot[0], end[1] - foot[1]
        width = math.hypot(ux, uy)
        height = math.hypot(a[0] - foot[0], a[1] - foot[1])
        if width < 1e-4 or height < 1e-4:
            continue
        cross = ux * (a[1] - foot[1]) - uy * (a[0] - foot[0])
        if abs(cross) < 1e-8:
            continue
        sign = 1 if cross > 0 else -1
        ox = foot[0] - ux / width * pad + uy / width * sign * pad
        oy = foot[1] - uy / width * pad - ux / width * sign * pad
        w = (width + pad * 2.5) * 2.0
        h = height + pad * 2.5
        rz = math.degrees(math.atan2(uy, ux))
        rows.append([
            100003, round(ox, 4), round(oy, 4), round(w, 4), round(h, 4),
            0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 1, sign, round(rz, 4),
            rgb[0], rgb[1], rgb[2], 255, 0, 0, 1
        ])
    return rows


def projected_vertices(row: list[float]) -> list[tuple[float, float]]:
    """Exact native projection matching abyss_traveler_portraits.lua & transparent-card-icons.mjs."""
    img, x, y, w, h, px, py, _, _, _, _, sx, sy, rz, _, _, _, _, rx, ry, masked = row
    A, B, C = math.radians(rx), math.radians(ry), math.radians(rz)
    ax, bx = math.cos(A), math.sin(A)
    ay, by = math.cos(B), math.sin(B)
    az, bz = math.cos(C), math.sin(C)
    m = ay * az + by * bx * bz
    n = -ay * bz + by * bx * az
    o = ax * bz
    p2 = ax * az
    if masked == 1:
        pts = [(w / 2.0, 0.0), (w, 0.0), (w / 2.0, h)]
    elif img == 100003:
        pts = [(0.0, 0.0), (w, 0.0), (w / 2.0, h)]
    elif img == 100002:
        pts = [
            (w / 2.0 + w / 2.0 * math.cos(2 * math.pi * k / 24),
             h / 2.0 + h / 2.0 * math.sin(2 * math.pi * k / 24))
            for k in range(24)
        ]
    else:
        pts = [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)]
    out = []
    for a, b in pts:
        ux = (a - px * w) * sx
        uy = (b - py * h) * sy
        out.append((x + m * ux + n * uy, y + o * ux + p2 * uy))
    return out


def compile_pack_to_rows(pack: dict, w_out: int, h_out: int,
                         reveal_group_size: int = 60, edge_bleed: float = 0.25,
                         max_single_axis_deg: float = 82.0) -> tuple[list[list[float]], list[bool]]:
    """Compile segment-lowpoly.py shapes into validated 21-column native runtime rows."""
    w_fit, h_fit = float(pack['width']), float(pack['height'])
    kx, ky = w_out / w_fit, h_out / h_fit
    rows = []
    pair_spans = []
    for shape in pack['shapes']:
        rgb = _hex_to_rgb(shape['colour'])
        stype = shape['type']
        if stype == 'nativeTriangle':
            p = shape['placement']
            rx, ry = float(p['rx']), float(p['ry'])
            if abs(rx) <= max_single_axis_deg and abs(ry) <= max_single_axis_deg and (rx == 0 or ry == 0):
                nx = p['cx'] * kx - w_out / 2.0
                ny = p['cy'] * ky - h_out / 2.0
                w = p['w'] * kx
                h = p['h'] * ky
                rz = float(p['rz'])
                if w > 0.05 and h > 0.05:
                    cand = [
                        100003, round(nx, 4), round(ny, 4), round(w, 4), round(h, 4),
                        0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, round(rz, 4),
                        rgb[0], rgb[1], rgb[2], 255, round(rx, 4), round(ry, 4), 0
                    ]
                    verts = projected_vertices(cand)
                    if all(abs(vx) <= w_out / 2.0 and abs(vy) <= h_out / 2.0 for vx, vy in verts):
                        rows.append(cand)
                        continue
            # Fallback to masked half-triangle pair if extreme angle or edge overshoot
            sub = _half_triangle_rows(shape['points'], rgb, w_fit, h_fit, w_out, h_out, edge_bleed)
            if sub:
                start_idx = len(rows)
                rows.extend(sub)
                if len(sub) > 1:
                    pair_spans.append((start_idx, len(rows)))
        elif stype == 'rect':
            bx, by, bw, bh = shape['box']
            nx = (bx + bw / 2.0) * kx - w_out / 2.0
            ny = h_out / 2.0 - (by + bh / 2.0) * ky
            w, h = bw * kx, bh * ky
            if w > 0.05 and h > 0.05:
                rows.append([
                    100001, round(nx, 4), round(ny, 4), round(w, 4), round(h, 4),
                    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0,
                    rgb[0], rgb[1], rgb[2], 255, 0, 0, 0
                ])
        elif stype == 'polygon':
            sub = _half_triangle_rows(shape['points'], rgb, w_fit, h_fit, w_out, h_out, edge_bleed)
            if sub:
                start_idx = len(rows)
                rows.extend(sub)
                if len(sub) > 1:
                    pair_spans.append((start_idx, len(rows)))
        else:
            raise ValueError(f'Unsupported shape type: {stype}')

    # Clamp any tiny sub-pixel boundary overhang on half-triangles if needed
    clean_rows = []
    for row in rows:
        verts = projected_vertices(row)
        max_ox = max(abs(vx) - w_out / 2.0 for vx, _ in verts)
        max_oy = max(abs(vy) - h_out / 2.0 for _, vy in verts)
        if max_ox > 0 or max_oy > 0:
            if max_ox <= 1.5 and max_oy <= 1.5:
                xs = [vx for vx, _ in verts]
                ys = [vy for _, vy in verts]
                if max(xs) > w_out / 2.0:
                    row[1] = round(row[1] - (max(xs) - w_out / 2.0 + 1e-3), 4)
                elif min(xs) < -w_out / 2.0:
                    row[1] = round(row[1] + (-w_out / 2.0 - min(xs) + 1e-3), 4)
                if max(ys) > h_out / 2.0:
                    row[2] = round(row[2] - (max(ys) - h_out / 2.0 + 1e-3), 4)
                elif min(ys) < -h_out / 2.0:
                    row[2] = round(row[2] + (-h_out / 2.0 - min(ys) + 1e-3), 4)
        clean_rows.append(row)

    groups = max(1, math.ceil(len(clean_rows) / reveal_group_size))
    reveal_with_next = [False] * groups
    for start_idx, end_idx in pair_spans:
        for r_idx in range(start_idx + 1, end_idx):
            if r_idx % reveal_group_size == 0:
                g = r_idx // reveal_group_size - 1
                if 0 <= g < len(reveal_with_next):
                    reveal_with_next[g] = True
    return clean_rows, reveal_with_next


def validate_native_rows(rows: list[list[float]], width: int, height: int) -> dict:
    """Strictly validate 21-column native rows against runtime contract."""
    half_w, half_h = width / 2.0, height / 2.0
    max_oob = 0.0
    half_triangles = 0
    single_axis = 0
    rects = 0
    circles = 0
    has_backing = False
    for i, row in enumerate(rows):
        assert len(row) == 21, f'Row {i} must have 21 columns, got {len(row)}'
        assert all(isinstance(v, (int, float)) and math.isfinite(v) for v in row), f'Row {i} has non-finite value'
        img, x, y, w, h, px, py, ax0, ay0, ax1, ay1, sx, sy, rz, r, g, b, a, rx, ry, masked = row
        assert img in (100001, 100002, 100003), f'Row {i} invalid image id {img}'
        assert w > 0.02 and h > 0.02, f'Row {i} invalid size ({w}, {h})'
        assert 0 <= px <= 1 and 0 <= py <= 1, f'Row {i} invalid pivot'
        assert sx in (-1, 1) and sy in (-1, 1), f'Row {i} invalid scale'
        assert rx * ry == 0, f'Row {i} violates single-axis rotation: rx={rx}, ry={ry}'
        assert abs(rx) <= 85 and abs(ry) <= 85 and abs(rz) <= 180.01, f'Row {i} angle out of range'
        assert all(isinstance(c, int) and 0 <= c <= 255 for c in (r, g, b, a)), f'Row {i} invalid RGBA'
        assert masked in (0, 1), f'Row {i} invalid mask flag {masked}'
        if masked == 1:
            assert img == 100003 and rx == 0 and ry == 0, f'Row {i} invalid half-triangle'
            half_triangles += 1
        elif img == 100003:
            single_axis += 1
        elif img == 100002:
            circles += 1
        elif img == 100001:
            rects += 1
            if w >= width * 0.9 and h >= height * 0.9:
                has_backing = True
        for vx, vy in projected_vertices(row):
            oob = max(abs(vx) - half_w, abs(vy) - half_h, 0.0)
            if oob > max_oob:
                max_oob = oob
    assert not has_backing, 'Opaque full-canvas backing plate detected!'
    assert max_oob <= 0.01, f'Projected vertex out of bounds by {max_oob:.4f}px'
    return {
        'primitives': len(rows),
        'singleAxisTriangles': single_axis,
        'halfTriangles': half_triangles,
        'rects': rects,
        'circles': circles,
        'maxVertexOutOfBounds': round(max_oob, 6),
        'hasBackingPlate': has_backing,
    }


def rasterize_native_rows(rows: list[list[float]], width: int, height: int,
                          supersample: int = 2) -> np.ndarray:
    """Rasterize directly from final 21-column runtime rows into RGBA numpy array."""
    ss = supersample
    rw, rh = width * ss, height * ss
    rgb_buf = np.zeros((rh, rw, 3), dtype=np.uint8)
    alpha_buf = np.zeros((rh, rw), dtype=np.uint8)
    half_w, half_h = width / 2.0, height / 2.0
    for row in rows:
        verts = projected_vertices(row)
        pts = np.array(
            [[(vx + half_w) * ss, (half_h - vy) * ss] for vx, vy in verts],
            dtype=np.float64,
        )
        ipts = np.rint(pts).astype(np.int32)
        r, g, b, a = int(row[14]), int(row[15]), int(row[16]), int(row[17])
        if a >= 254:
            cv2.fillPoly(rgb_buf, [ipts], (r, g, b))
            cv2.fillPoly(alpha_buf, [ipts], 255)
        else:
            mask = np.zeros((rh, rw), dtype=np.uint8)
            cv2.fillPoly(mask, [ipts], 1)
            sel = mask > 0
            af = a / 255.0
            rgb_buf[sel] = np.rint(rgb_buf[sel] * (1.0 - af) + np.array([r, g, b]) * af).astype(np.uint8)
            alpha_buf[sel] = np.clip(np.rint(alpha_buf[sel] * (1.0 - af) + a), 0, 255).astype(np.uint8)
    if ss == 1:
        return np.dstack([rgb_buf, alpha_buf])
    rgb_pre = rgb_buf.astype(np.float32) * (alpha_buf[:, :, None].astype(np.float32) / 255.0)
    rgb_pre_ds = cv2.resize(rgb_pre, (width, height), interpolation=cv2.INTER_AREA)
    alpha_ds = cv2.resize(alpha_buf.astype(np.float32), (width, height), interpolation=cv2.INTER_AREA)
    safe_a = np.maximum(alpha_ds[:, :, None] / 255.0, 1e-6)
    rgb_ds = np.where(alpha_ds[:, :, None] > 1.0, np.clip(np.rint(rgb_pre_ds / safe_a), 0, 255), 0).astype(np.uint8)
    return np.dstack([rgb_ds, np.clip(np.rint(alpha_ds), 0, 255).astype(np.uint8)])


def composite_over_color(rgba: np.ndarray, bg_rgb: tuple[int, int, int]) -> np.ndarray:
    a = rgba[:, :, 3:4].astype(np.float32) / 255.0
    bg = np.array(bg_rgb, dtype=np.float32).reshape(1, 1, 3)
    out = rgba[:, :, :3].astype(np.float32) * a + bg * (1.0 - a)
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def compute_metrics(src_rgba: np.ndarray, ren_rgba: np.ndarray,
                    face_roi: tuple[float, float, float, float]) -> dict:
    """Compute PSNR, MAE (on dark composite + fg), faceMAE, and alphaIoU."""
    h, w = src_rgba.shape[:2]
    src_mask = src_rgba[:, :, 3] >= 128
    ren_mask = ren_rgba[:, :, 3] >= 128
    inter = int((src_mask & ren_mask).sum())
    union = int((src_mask | ren_mask).sum())
    alpha_iou = inter / max(1, union)

    src_comp = composite_over_color(src_rgba, (20, 27, 41)).astype(np.float32)
    ren_comp = composite_over_color(ren_rgba, (20, 27, 41)).astype(np.float32)
    err = ren_comp - src_comp
    mae = float(np.abs(err).mean())
    mse = float(np.square(err).mean())
    psnr = float(10.0 * math.log10(255.0 ** 2 / max(mse, 1e-9)))

    fg_union = src_mask | ren_mask
    fg_mae = float(np.abs(err[fg_union]).mean()) if fg_union.any() else 0.0
    fg_mse = float(np.square(err[fg_union]).mean()) if fg_union.any() else 0.0
    fg_psnr = float(10.0 * math.log10(255.0 ** 2 / max(fg_mse, 1e-9)))

    fx0, fy0, fx1, fy1 = face_roi
    lx0, ly0, lx1, ly1 = int(fx0 * w), int(fy0 * h), int(fx1 * w), int(fy1 * h)
    face_err = err[ly0:ly1, lx0:lx1]
    face_mask = fg_union[ly0:ly1, lx0:lx1]
    face_mae = float(np.abs(face_err[face_mask]).mean()) if face_mask.any() else float(np.abs(face_err).mean())

    return {
        'psnr': round(psnr, 2),
        'mae': round(mae, 3),
        'fgPsnr': round(fg_psnr, 2),
        'fgMae': round(fg_mae, 3),
        'faceMae': round(face_mae, 3),
        'alphaIoU': round(alpha_iou, 4),
    }


def build_ineffa_slot_icon(source_sha256: str, out_json: Path,
                           eval_src_96: np.ndarray, face_roi: tuple[float, float, float, float]) -> tuple[dict, np.ndarray, dict]:
    """Build a crisp ~72-primitive 96x96 static native vector bust emblem for Ineffa's roster slot.

    Presents Ineffa's signature silver-blue bob hair, winged maid headdress with brass
    gears, bright cyan eyes, navy maid collar, crimson bow, and cyan-gold core gem using
    strictly legal native 21-column primitives (zero half-triangles).
    """
    placement_mod = _load_module('native_triangle_placement', Path(__file__).with_name('native-triangle-placement.py'))
    rows = []

    def add_circle(cx, cy, w, h, hex_col, rz=0.0):
        r, g, b = _hex_to_rgb(hex_col)
        rows.append([100002, round(cx, 3), round(cy, 3), round(w, 3), round(h, 3),
                     0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, round(rz, 3), r, g, b, 255, 0, 0, 0])

    def add_rect(cx, cy, w, h, hex_col, rz=0.0):
        r, g, b = _hex_to_rgb(hex_col)
        rows.append([100001, round(cx, 3), round(cy, 3), round(w, 3), round(h, 3),
                     0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, round(rz, 3), r, g, b, 255, 0, 0, 0])

    def add_tri(p0, p1, p2, hex_col):
        """Place triangle given in centered Y-up coordinates [-48..48] via single-axis solver."""
        r, g, b = _hex_to_rgb(hex_col)
        ydown = [[p[0] + 48.0, 48.0 - p[1]] for p in (p0, p1, p2)]
        try:
            placed = placement_mod.place(ydown, 96.0)
        except ValueError:
            placed = None
        if placed and all(abs(t['rx']) <= 82 and abs(t['ry']) <= 82 for _, t in placed):
            for _, t in placed:
                rows.append([
                    100003, round(t['cx'] - 48.0, 4), round(t['cy'] - 48.0, 4),
                    round(t['w'], 4), round(t['h'], 4),
                    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, round(t['rz'], 4),
                    r, g, b, 255, round(t['rx'], 4), round(t['ry'], 4), 0
                ])
        else:
            rows.extend(_half_triangle_rows(ydown, (r, g, b), 96.0, 96.0, 96.0, 96.0, edge_bleed=0.15))

    # Palette sampled directly from Ineffa's official selection design
    INK = '#1B2436'
    NAVY = '#222F52'
    NAVY_HI = '#334570'
    WHITE = '#EEF4FA'
    SILVER = '#C4D7E3'
    HAIR_LT = '#D8EFF7'
    HAIR_MD = '#A8D0E0'
    HAIR_DK = '#6E9AB2'
    SKIN = '#FCECE4'
    SKIN_SH = '#E6CFC6'
    GOLD = '#CFA968'
    GOLD_DK = '#8F6D3C'
    GOLD_HI = '#F4E0B0'
    CYAN = '#36E2EB'
    CYAN_DK = '#198E9E'
    CYAN_HI = '#D4FCFF'
    CRIMSON = '#942142'

    # 1. Twin silver-white headdress wings (outline + feathers, graceful non-grazing angles)
    add_tri((-20, 22), (-40, 38), (-29, 14), INK)
    add_tri((-21, 23), (-37.5, 35.5), (-28.5, 16.5), SILVER)
    add_tri((-22, 24), (-34.5, 33), (-26.5, 20), WHITE)
    add_tri((20, 22), (40, 38), (29, 14), INK)
    add_tri((21, 23), (37.5, 35.5), (28.5, 16.5), SILVER)
    add_tri((22, 24), (34.5, 33), (26.5, 20), WHITE)

    # 2. Maid headband frills (dark backing + scalloped white crown + navy band + brass top crest)
    add_circle(0, 29, 44, 24, INK)
    for ox, oy, sz in [(-14, 34, 12), (-7, 38, 13), (0, 39.5, 14), (7, 38, 13), (14, 34, 12)]:
        add_circle(ox, oy, sz, sz, WHITE)
    add_circle(0, 27, 41, 20, NAVY)
    add_circle(0, 39, 7.5, 7.5, GOLD_DK)
    add_circle(0, 39, 5.2, 5.2, GOLD_HI)

    # 3. Back silver-blue bob hair silhouette (outline + layered locks)
    add_circle(0, 7, 50, 50, INK)
    add_tri((-25, 12), (-30, -14), (-10, -17), INK)
    add_tri((25, 12), (30, -14), (10, -17), INK)
    add_circle(0, 9, 46, 46, HAIR_DK)
    add_tri((-23, 12), (-27.5, -12), (-11, -15), HAIR_MD)
    add_tri((23, 12), (27.5, -12), (11, -15), HAIR_MD)
    add_tri((-21, 10), (-24, -10), (-14, -12), HAIR_LT)
    add_tri((21, 10), (24, -10), (14, -12), HAIR_LT)

    # 4. Shoulders & navy maid uniform + white ruffled lapels + crimson bow + cyan-gold core gem
    add_tri((-37, -45), (37, -45), (0, -10), INK)
    add_tri((-34, -44), (34, -44), (0, -13), NAVY)
    add_tri((-28, -44), (-14, -44), (-18, -21), NAVY_HI)
    add_tri((28, -44), (14, -44), (18, -21), NAVY_HI)
    # White maid collar ruffles
    add_tri((-23, -23), (-11, -26), (-14, -42), WHITE)
    add_tri((23, -23), (11, -26), (14, -42), WHITE)
    add_tri((-13, -24), (13, -24), (0, -35), WHITE)
    # Neck
    add_rect(0, -19, 10, 11, INK)
    add_rect(0, -19, 7.5, 9.5, '#3E4960')
    # Crimson ribbon bow
    add_tri((-11, -30), (0, -34), (-9, -39), CRIMSON)
    add_tri((11, -30), (0, -34), (9, -39), CRIMSON)
    # Iconic gold-framed glowing cyan core gem on chest/collar
    add_circle(0, -30, 12.5, 12.5, GOLD_DK)
    add_circle(0, -30, 10.2, 10.2, GOLD_HI)
    add_circle(0, -30, 7.6, 7.6, CYAN_DK)
    add_circle(0, -30, 5.4, 5.4, CYAN)
    add_circle(-1.2, -28.8, 2.2, 2.2, CYAN_HI)

    # 5. Clean anime face oval + chin + subtle shadow
    add_circle(0, 1, 31, 33, INK)
    add_tri((-14.5, -2), (14.5, -2), (0, -18.5), INK)
    add_circle(0, 1.5, 28.5, 30.5, SKIN)
    add_tri((-13, -2), (13, -2), (0, -16.5), SKIN)
    # Soft blush
    add_circle(-8.5, -4.0, 5.5, 2.8, SKIN_SH)
    add_circle(8.5, -4.0, 5.5, 2.8, SKIN_SH)

    # 6. Signature bright cyan anime eyes (left & right) + calm mouth
    for sx in (-1, 1):
        ex = sx * 7.8
        add_rect(ex, 3.6, 9.2, 2.2, INK, rz=sx * -5)      # upper eyelash
        add_circle(ex, 0.8, 8.2, 5.2, WHITE)               # sclera
        add_circle(ex, 0.6, 5.2, 5.0, CYAN_DK)             # outer iris
        add_circle(ex, 0.4, 3.8, 3.8, CYAN)                # bright cyan iris
        add_circle(ex, 0.8, 2.0, 2.2, INK)                 # pupil
        add_circle(ex - 1.2, 1.8, 1.6, 1.6, CYAN_HI)       # specular highlight
    # Calm neutral mouth
    add_rect(0, -9.5, 5.2, 1.3, '#8F6A63')

    # 7. Front silver-blue hair crown & signature bangs cleanly above eyelashes
    add_circle(0, 19.5, 38, 22, HAIR_LT)
    add_tri((-17, 23), (-12, 6.5), (-7, 21), HAIR_LT)
    add_tri((-7, 23), (-2, 6.8), (3, 21.5), HAIR_LT)
    add_tri((3, 23), (8, 6.8), (14, 21), HAIR_LT)
    add_tri((12, 23), (17, 7.0), (20, 19), HAIR_MD)
    # Subtle hair highlight arc
    add_rect(0, 20.5, 22, 2.6, WHITE)

    # 8. Twin brass clockwork side gears (left & right temples)
    for sx in (-1, 1):
        gx, gy = sx * 22.5, 19.0
        add_circle(gx, gy, 13.5, 13.5, INK)
        add_circle(gx, gy, 11.4, 11.4, GOLD_DK)
        add_circle(gx, gy, 8.8, 8.8, GOLD)
        add_circle(gx, gy, 4.2, 4.2, GOLD_HI)

    val = validate_native_rows(rows, 96, 96)
    drawing = {
        'width': 96,
        'height': 96,
        'count': len(rows),
        'rows': rows,
        'revealWithNext': [False] * max(1, math.ceil(len(rows) / 60)),
        'root': [0, 0, 96, 96, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0],
        'renderProfile': 'lowpoly-v1',
        'cache': True,
        'runtimeV2': True,
        'transparent': True,
        'authoredVectorEmblem': True,
        'sourceSha256': source_sha256,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(drawing, separators=(',', ':')) + '\n').encode('utf8')
    out_json.write_bytes(payload)
    ren_96 = rasterize_native_rows(rows, 96, 96, supersample=3)
    metrics = {
        **val,
        **compute_metrics(eval_src_96, ren_96, face_roi),
        'fileBytes': len(payload),
        'width': 96,
        'height': 96,
        'jsonSha256': sha256_bytes(payload),
        'sourceSha256': source_sha256,
    }
    return drawing, ren_96, metrics


def fit_single_asset(canvas_rgba: np.ndarray, w_out: int, h_out: int,
                     budget: int, colors: int, spatial: int, color_range: int,
                     minimum_area: int, face_roi: tuple[float, float, float, float],
                     face_fraction: float, source_sha256: str,
                     out_json: Path, edge_bleed: float = 0.25) -> tuple[dict, np.ndarray, dict]:
    """Run segment-lowpoly.py (--transparent --face-roi), compile 21-col rows, validate & save."""
    h_fit, w_fit = canvas_rgba.shape[:2]
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        src_png = tmp_dir / 'input.png'
        fit_dir = tmp_dir / 'fit'
        Image.fromarray(canvas_rgba, mode='RGBA').save(src_png)
        _get_segment_lowpoly().fit(
            source=src_png,
            output=fit_dir,
            budgets=[budget],
            colors=colors,
            width=w_fit,
            triangle_mode='single-axis',
            spatial=spatial,
            color_range=color_range,
            minimum_area=minimum_area,
            face_fraction=face_fraction,
            character_priority=False,
            features_source=None,
            transparent=True,
            face_roi=face_roi,
        )
        pack = json.loads((fit_dir / f'budget-{budget}.json').read_text(encoding='utf8'))

    rows, reveal_with_next = compile_pack_to_rows(pack, w_out, h_out, edge_bleed=edge_bleed)
    val = validate_native_rows(rows, w_out, h_out)

    drawing = {
        'width': w_out,
        'height': h_out,
        'count': len(rows),
        'rows': rows,
        'revealWithNext': reveal_with_next,
        'root': [0, 0, w_out, w_out, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0],
        'renderProfile': 'lowpoly-v1',
        'cache': True,
        'runtimeV2': True,
        'transparent': True,
        'sourceSha256': source_sha256,
        'faceRoi': list(face_roi),
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(drawing, separators=(',', ':')) + '\n').encode('utf8')
    out_json.write_bytes(payload)

    ren_rgba = rasterize_native_rows(rows, w_out, h_out, supersample=2)
    if (w_fit, h_fit) != (w_out, h_out):
        src_rgb_ds = Image.fromarray(canvas_rgba[:, :, :3], mode='RGB').resize((w_out, h_out), Image.Resampling.LANCZOS)
        src_a_ds = Image.fromarray(canvas_rgba[:, :, 3], mode='L').resize((w_out, h_out), Image.Resampling.LANCZOS)
        eval_src = np.dstack([np.asarray(src_rgb_ds), np.where(np.asarray(src_a_ds) >= 128, 255, 0).astype(np.uint8)])
    else:
        eval_src = canvas_rgba

    metrics = {
        **val,
        **compute_metrics(eval_src, ren_rgba, face_roi),
        'fileBytes': len(payload),
        'width': w_out,
        'height': h_out,
        'budget': budget,
        'jsonSha256': sha256_bytes(payload),
        'sourceSha256': source_sha256,
    }
    return drawing, ren_rgba, metrics


def make_dark_selection_backdrop(w: int = 1280, h: int = 720) -> np.ndarray:
    """Subtle dark Abyss selection backdrop for realistic 100% inspection."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (xx - 960.0) / 520.0
    dy = (yy - 320.0) / 420.0
    glow = np.exp(-(dx * dx + dy * dy)) * 28.0
    grad_y = (yy / h) * 14.0
    r = np.clip(16 + glow * 0.65 - grad_y * 0.3, 8, 60)
    g = np.clip(24 + glow * 0.95 - grad_y * 0.4, 12, 75)
    b = np.clip(38 + glow * 1.25 - grad_y * 0.5, 20, 96)
    return np.dstack([r, g, b]).astype(np.uint8)


def render_previews(preview_dir: Path,
                    sel_src: np.ndarray | None = None, sel_ren: np.ndarray | None = None,
                    sel_face_roi: tuple | None = None, sel_metrics: dict | None = None,
                    bat_src_133: np.ndarray | None = None, bat_ren_133: np.ndarray | None = None,
                    bat_metrics: dict | None = None,
                    slot_src_96: np.ndarray | None = None, slot_ren_96: np.ndarray | None = None,
                    slot_metrics: dict | None = None):
    """Generate 100% and 200% offscreen verification PNGs for whichever assets were fitted."""
    preview_dir.mkdir(parents=True, exist_ok=True)

    if sel_src is not None and sel_ren is not None and sel_face_roi is not None and sel_metrics is not None:
        # 1. selection-100pct-dark.png (1280x720 dark selection backdrop + left info safe-zone wireframe)
        bg = make_dark_selection_backdrop(1280, 720)
        a = sel_ren[:, :, 3:4].astype(np.float32) / 255.0
        comp = np.clip(np.rint(sel_ren[:, :, :3].astype(np.float32) * a + bg.astype(np.float32) * (1.0 - a)), 0, 255).astype(np.uint8)
        im_dark = Image.fromarray(comp, mode='RGB')
        draw = ImageDraw.Draw(im_dark)
        draw.rectangle([115, 216, 590, 464], outline='#6EE7FF', width=2)
        draw.text((125, 224), 'LEFT INFO SAFE ZONE [115..590, 216..464]', fill='#6EE7FF')
        draw.rectangle([760, 20, 1180, 700], outline='#44607A', width=1)
        draw.text((16, 14),
                  f"Ineffa Selection 100% (1280x720) | prims={sel_metrics['primitives']} half={sel_metrics['halfTriangles']} "
                  f"PSNR={sel_metrics['psnr']}dB fgPSNR={sel_metrics['fgPsnr']}dB faceMAE={sel_metrics['faceMae']} alphaIoU={sel_metrics['alphaIoU']}",
                  fill='#E8F4FF')
        im_dark.save(preview_dir / 'selection-100pct-dark.png')

        # 2. selection-tricolor.png (Black / White / #20F84D 3-backdrop edge check)
        ys, xs = np.where((sel_ren[:, :, 3] >= 32) | (sel_src[:, :, 3] >= 32))
        cx0, cy0 = max(0, int(xs.min()) - 24), max(0, int(ys.min()) - 24)
        cx1, cy1 = min(1280, int(xs.max()) + 24), min(720, int(ys.max()) + 24)
        crop_ren = sel_ren[cy0:cy1, cx0:cx1]
        cw, ch = crop_ren.shape[1], crop_ren.shape[0]
        tri = Image.new('RGB', (cw * 3, ch + 32), (24, 28, 36))
        tdraw = ImageDraw.Draw(tri)
        for idx, (label, col, tcol) in enumerate([
            ('Black #000000', (0, 0, 0), '#FFFFFF'),
            ('White #FFFFFF', (255, 255, 255), '#FFFFFF'),
            ('Chroma #20F84D', (32, 248, 77), '#FFFFFF'),
        ]):
            panel = composite_over_color(crop_ren, col)
            tri.paste(Image.fromarray(panel, mode='RGB'), (idx * cw, 32))
            tdraw.text((idx * cw + 12, 8), label, fill=tcol)
        tri.save(preview_dir / 'selection-tricolor.png')

        # 3. selection-face-200pct-compare.png (Source vs 21-col Native 200% zoom side-by-side)
        fx0, fy0, fx1, fy1 = sel_face_roi
        h_s, w_s = sel_src.shape[:2]
        zx0 = max(0, int((fx0 - 0.04) * w_s))
        zy0 = max(0, int((fy0 - 0.07) * h_s))
        zx1 = min(w_s, int((fx1 + 0.04) * w_s))
        zy1 = min(h_s, int((fy1 + 0.06) * h_s))
        zw, zh = (zx1 - zx0) * 2, (zy1 - zy0) * 2
        src_zoom = Image.fromarray(composite_over_color(sel_src[zy0:zy1, zx0:zx1], (20, 27, 41)), mode='RGB').resize((zw, zh), Image.Resampling.NEAREST)
        ren_zoom = Image.fromarray(composite_over_color(sel_ren[zy0:zy1, zx0:zx1], (20, 27, 41)), mode='RGB').resize((zw, zh), Image.Resampling.NEAREST)
        ren_zoom_green = Image.fromarray(composite_over_color(sel_ren[zy0:zy1, zx0:zx1], (32, 248, 77)), mode='RGB').resize((zw, zh), Image.Resampling.NEAREST)
        face_sheet = Image.new('RGB', (zw * 3 + 32, zh + 44), (18, 22, 30))
        fdraw = ImageDraw.Draw(face_sheet)
        face_sheet.paste(src_zoom, (8, 36))
        face_sheet.paste(ren_zoom, (zw + 16, 36))
        face_sheet.paste(ren_zoom_green, (zw * 2 + 24, 36))
        fdraw.text((12, 10), 'Source Despilled (200%)', fill='#E8F4FF')
        fdraw.text((zw + 20, 10), f"21-Col Native Raster (200%) | faceMAE={sel_metrics['faceMae']}", fill='#8CF7FF')
        fdraw.text((zw * 2 + 28, 10), '21-Col Native on #20F84D (200%)', fill='#A8FFB8')
        face_sheet.save(preview_dir / 'selection-face-200pct-compare.png')

    if (bat_src_133 is not None and bat_ren_133 is not None and bat_metrics is not None) or (
        slot_src_96 is not None and slot_ren_96 is not None and slot_metrics is not None
    ):
        # 4. battle-100pct-and-200pct.png (supports battle-only, slot-only, or combined sheet)
        sheet = Image.new('RGB', (1120, 560), (16, 20, 28))
        sdraw = ImageDraw.Draw(sheet)
        header_parts = []
        if bat_metrics is not None:
            header_parts.append(
                f"Ineffa Battle 133x133 | prims={bat_metrics['primitives']} half={bat_metrics['halfTriangles']} "
                f"PSNR={bat_metrics['psnr']}dB fgPSNR={bat_metrics['fgPsnr']}dB faceMAE={bat_metrics['faceMae']} alphaIoU={bat_metrics['alphaIoU']}"
            )
        if slot_metrics is not None:
            header_parts.append(
                f"Slot 96x96 | prims={slot_metrics['primitives']} half={slot_metrics['halfTriangles']}"
            )
        sdraw.text((16, 12), '  ||  '.join(header_parts), fill='#E8F4FF')

        if bat_src_133 is not None and bat_ren_133 is not None:
            b_src_dark = Image.fromarray(composite_over_color(bat_src_133, (23, 33, 43)), mode='RGB')
            b_ren_dark = Image.fromarray(composite_over_color(bat_ren_133, (23, 33, 43)), mode='RGB')
            b_ren_green = Image.fromarray(composite_over_color(bat_ren_133, (32, 248, 77)), mode='RGB')
            b_ren_white = Image.fromarray(composite_over_color(bat_ren_133, (255, 255, 255)), mode='RGB')
            sdraw.text((16, 44), 'Battle Src 100% (133)', fill='#CCCCCC')
            sheet.paste(b_src_dark, (16, 66))
            sdraw.text((170, 44), 'Battle Native 100% (133)', fill='#8CF7FF')
            sheet.paste(b_ren_dark, (170, 66))
            sdraw.text((324, 44), 'Battle White 100%', fill='#CCCCCC')
            sheet.paste(b_ren_white, (324, 66))
            sdraw.text((478, 44), 'Battle #20F84D 100%', fill='#A8FFB8')
            sheet.paste(b_ren_green, (478, 66))

            sdraw.text((16, 240), 'Battle Source 200% (266x266)', fill='#CCCCCC')
            sheet.paste(b_src_dark.resize((266, 266), Image.Resampling.NEAREST), (16, 264))
            sdraw.text((300, 240), 'Battle 21-Col Native 200% (Dark)', fill='#8CF7FF')
            sheet.paste(b_ren_dark.resize((266, 266), Image.Resampling.NEAREST), (300, 264))
            sdraw.text((584, 240), 'Battle 21-Col Native 200% (#20F84D)', fill='#A8FFB8')
            sheet.paste(b_ren_green.resize((266, 266), Image.Resampling.NEAREST), (584, 264))

        if slot_src_96 is not None and slot_ren_96 is not None:
            s_src_plate = Image.fromarray(composite_over_color(slot_src_96, (48, 51, 65)), mode='RGB')
            s_ren_plate = Image.fromarray(composite_over_color(slot_ren_96, (48, 51, 65)), mode='RGB')
            s_ren_green = Image.fromarray(composite_over_color(slot_ren_96, (32, 248, 77)), mode='RGB')
            sdraw.text((660, 44), 'Slot Src 100% (96)', fill='#CCCCCC')
            sheet.paste(s_src_plate, (660, 66))
            sdraw.text((780, 44), 'Slot Native 100% (96)', fill='#8CF7FF')
            sheet.paste(s_ren_plate, (780, 66))
            sdraw.text((900, 44), 'Slot Native 200% (192)', fill='#8CF7FF')
            sheet.paste(s_ren_plate.resize((192, 192), Image.Resampling.NEAREST), (900, 66))
            sdraw.text((900, 276), 'Slot #20F84D 200%', fill='#A8FFB8')
            sheet.paste(s_ren_green.resize((192, 192), Image.Resampling.NEAREST), (900, 298))

        sheet.save(preview_dir / 'battle-100pct-and-200pct.png')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', choices=['all', 'selection', 'battle', 'slot'], default='all',
                        help='Fit all assets or a single target (selection, battle, or slot) without requiring unused master inputs.')
    parser.add_argument('--selection-src', type=Path, default=DEFAULT_SELECTION_SRC,
                        help=f'Selection master image (RGBA transparent PNG or #00FF00 greenscreen). Default: {DEFAULT_SELECTION_SRC}')
    parser.add_argument('--battle-src', type=Path, default=DEFAULT_BATTLE_SRC,
                        help=f'Battle master image (RGBA transparent PNG or #00FF00 greenscreen). Default: {DEFAULT_BATTLE_SRC}')
    parser.add_argument('--avatar-src', type=Path, default=DEFAULT_AVATAR_SRC,
                        help=f'Roster slot avatar master image (RGBA transparent PNG or #00FF00 greenscreen). Default: {DEFAULT_AVATAR_SRC}')
    parser.add_argument('--out-dir', type=Path, default=ART_DIR)
    parser.add_argument('--preview-dir', type=Path, default=DEFAULT_PREVIEW_DIR)
    parser.add_argument('--selection-budget', type=int, default=1300,
                        help='Selection foreground primitive budget (sweet spot 1100-1400, cap 1600; default: 1300).')
    parser.add_argument('--battle-budget', type=int, default=600,
                        help='Battle 133x133 primitive budget (sweet spot 500-650, cap 800; default: 600).')
    parser.add_argument('--slot-budget', type=int, default=200,
                        help='Roster slot 96x96 primitive budget (sweet spot 160-240, cap 300; default: 200).')
    parser.add_argument('--slot-mode', choices=['auto', 'fit', 'vector'], default='auto',
                        help='Slot icon strategy: fit uses --slot-budget on avatar/cropped master; vector builds authored bust; auto fits when --avatar-src exists else vector.')
    args = parser.parse_args()

    run_sel = args.only in ('all', 'selection')
    run_bat = args.only in ('all', 'battle')
    run_slot = args.only in ('all', 'slot')

    sel_rgba_raw = None
    sel_sha = None
    sel_canvas = sel_ren = sel_face_roi = sel_metrics = sel_place = None
    bat_src_133 = bat_ren_133 = bat_metrics = None
    slot_src_96 = slot_ren_96 = slot_metrics = None

    if run_sel:
        sel_sha = sha256_bytes(args.selection_src.read_bytes())
        sel_rgba_raw = extract_foreground_rgba(args.selection_src)
        # Selection foreground (1280x720, right golden position avoiding [115..590, 216..464])
        sel_canvas, sel_place = place_rgba_on_canvas(
            sel_rgba_raw, canvas_w=1280, canvas_h=720, target_h=648, dst_x0=708, dst_y0=36
        )
        sel_face_roi = detect_face_roi(sel_canvas, upper_frac=0.35)
        print(f'[selection] placed={sel_place["dstBox"]} face_roi={sel_face_roi}', flush=True)
        _, sel_ren, sel_metrics = fit_single_asset(
            canvas_rgba=sel_canvas,
            w_out=1280, h_out=720,
            budget=args.selection_budget,
            colors=16, spatial=10, color_range=28, minimum_area=24,
            face_roi=sel_face_roi, face_fraction=0.28,
            source_sha256=sel_sha,
            out_json=args.out_dir / 'selection/ineffa-selection-fg.json',
            edge_bleed=0.25,
        )
        print('[selection] metrics:', json.dumps(sel_metrics), flush=True)

    if run_bat:
        bat_sha = sha256_bytes(args.battle_src.read_bytes())
        bat_rgba_raw = extract_foreground_rgba(args.battle_src)
        # Battle full-body (fit at 399x399 = 3x 133x133 for subpixel contours, compile to 133x133)
        bat_canvas_3x, bat_place = place_rgba_on_canvas(
            bat_rgba_raw, canvas_w=399, canvas_h=399, target_h=363
        )
        bat_face_roi = detect_face_roi(bat_canvas_3x, upper_frac=0.38)
        print(f'[battle133] placed_3x={bat_place["dstBox"]} face_roi={bat_face_roi}', flush=True)
        _, bat_ren_133, bat_metrics = fit_single_asset(
            canvas_rgba=bat_canvas_3x,
            w_out=133, h_out=133,
            budget=args.battle_budget,
            colors=14, spatial=6, color_range=28, minimum_area=14,
            face_roi=bat_face_roi, face_fraction=0.26,
            source_sha256=bat_sha,
            out_json=args.out_dir / 'battle133/ineffa-battle-native-v1.json',
            edge_bleed=0.20,
        )
        print('[battle133] metrics:', json.dumps(bat_metrics), flush=True)
        bat_src_133 = np.dstack([
            np.asarray(Image.fromarray(bat_canvas_3x[:, :, :3], mode='RGB').resize((133, 133), Image.Resampling.LANCZOS)),
            np.where(np.asarray(Image.fromarray(bat_canvas_3x[:, :, 3], mode='L').resize((133, 133), Image.Resampling.LANCZOS)) >= 128, 255, 0).astype(np.uint8),
        ])

    if run_slot:
        has_avatar = args.avatar_src.exists()
        slot_mode = ('fit' if has_avatar else 'vector') if args.slot_mode == 'auto' else args.slot_mode
        if has_avatar:
            slot_source_sha = sha256_bytes(args.avatar_src.read_bytes())
            slot_rgba_raw = extract_foreground_rgba(args.avatar_src)
            slot_canvas_3x, _ = place_rgba_on_canvas(slot_rgba_raw, canvas_w=288, canvas_h=288, target_h=264)
            slot_src_96, _ = place_rgba_on_canvas(slot_rgba_raw, canvas_w=96, canvas_h=96, target_h=88)
        else:
            if sel_rgba_raw is None:
                sel_sha = sha256_bytes(args.selection_src.read_bytes())
                sel_rgba_raw = extract_foreground_rgba(args.selection_src)
            slot_source_sha = sel_sha
            ys_s, _ = np.where(sel_rgba_raw[:, :, 3] >= 128)
            raw_face = detect_face_roi(sel_rgba_raw, upper_frac=0.35)
            rh, rw = sel_rgba_raw.shape[:2]
            fcx = (raw_face[0] + raw_face[2]) * 0.5 * rw
            f_top = int(ys_s.min())
            bust_size = int((raw_face[3] * rh - f_top) * 1.48)
            bx0 = max(0, int(round(fcx - bust_size * 0.5)))
            by0 = max(0, f_top - 4)
            bx1 = min(rw, bx0 + bust_size)
            by1 = min(rh, by0 + bust_size)
            slot_canvas_3x, _ = place_rgba_on_canvas(
                sel_rgba_raw, canvas_w=288, canvas_h=288, target_h=264,
                crop_box=(bx0, by0, bx1, by1)
            )
            slot_src_96, _ = place_rgba_on_canvas(
                sel_rgba_raw, canvas_w=96, canvas_h=96, target_h=88,
                crop_box=(bx0, by0, bx1, by1)
            )
        slot_face_roi = detect_face_roi(slot_src_96, upper_frac=0.75)
        if slot_mode == 'fit':
            _, slot_ren_96, slot_metrics = fit_single_asset(
                canvas_rgba=slot_canvas_3x,
                w_out=96, h_out=96,
                budget=args.slot_budget,
                colors=12, spatial=5, color_range=28, minimum_area=12,
                face_roi=slot_face_roi, face_fraction=0.30,
                source_sha256=slot_source_sha,
                out_json=args.out_dir / 'slot/ineffa-slot-icon.json',
                edge_bleed=0.18,
            )
        else:
            _, slot_ren_96, slot_metrics = build_ineffa_slot_icon(
                source_sha256=slot_source_sha,
                out_json=args.out_dir / 'slot/ineffa-slot-icon.json',
                eval_src_96=slot_src_96,
                face_roi=slot_face_roi,
            )
        print('[slot] metrics:', json.dumps(slot_metrics), flush=True)

    # Update manifest.json in art/characters/defect-ineffa/ (preserving untouched assets on --only runs)
    manifest_path = args.out_dir / 'manifest.json'
    existing_assets = {}
    if manifest_path.exists():
        try:
            existing_assets = json.loads(manifest_path.read_text(encoding='utf8')).get('assets', {})
        except (ValueError, OSError):
            existing_assets = {}
    if sel_metrics is not None and sel_place is not None:
        existing_assets['selection'] = {
            'path': 'art/characters/defect-ineffa/selection/ineffa-selection-fg.json',
            'placement': sel_place['dstBox'],
            'safeZoneCleared': [115, 216, 590, 464],
            **sel_metrics,
        }
    if bat_metrics is not None:
        existing_assets['battle133'] = {
            'path': 'art/characters/defect-ineffa/battle133/ineffa-battle-native-v1.json',
            'facing': 'right',
            **bat_metrics,
        }
    if slot_metrics is not None:
        existing_assets['slot'] = {
            'path': 'art/characters/defect-ineffa/slot/ineffa-slot-icon.json',
            **slot_metrics,
        }
    manifest = {
        'characterId': 'defect',
        'codename': 'defect-ineffa',
        'displayName': '伊涅芙',
        'renderProfile': 'lowpoly-v1',
        'transparentForeground': True,
        'generator': 'scripts/art/fit-ineffa-character.py',
        'assets': existing_assets,
    }
    args.out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf8')

    # Render offscreen 100% / 200% previews + metrics.json
    render_previews(
        args.preview_dir,
        sel_canvas, sel_ren, sel_face_roi, sel_metrics,
        bat_src_133, bat_ren_133, bat_metrics,
        slot_src_96, slot_ren_96, slot_metrics,
    )
    metrics_out = {}
    if sel_metrics is not None:
        metrics_out['selection'] = sel_metrics
    if bat_metrics is not None:
        metrics_out['battle133'] = bat_metrics
    if slot_metrics is not None:
        metrics_out['slot'] = slot_metrics
    (args.preview_dir / 'metrics.json').write_text(
        json.dumps(metrics_out, indent=2) + '\n',
        encoding='utf8',
    )
    print(f'Wrote assets to {args.out_dir} and previews to {args.preview_dir}')


if __name__ == '__main__':
    main()

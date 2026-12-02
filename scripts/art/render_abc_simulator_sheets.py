#!/usr/bin/env python3
"""Render REAL BeyondSimulator A/B/C side-by-side comparison sheets from the fitted JSONs.

Produces genuine BeyondSimulator PNG screenshots via scripts/art/simulator_render_helper.mjs:
1. `abc_sheet_lumine_portrait_b120.png`:
   Top row: Route A / Route B / Route C at display size (100% budget = 120 controls)
   Bottom row: 200% Face Zoom of Route A / Route B / Route C!
2. `abc_sheet_starfall_sword_b60.png`:
   Route A / Route B / Route C side-by-side at 100% budget = 60 controls (plus 60% = 36 row!)
3. `abc_sheet_landscape_v1_b45.png`:
   Route A / Route B / Route C side-by-side at 100% budget = 45 controls (plus 200% face zoom!)
4. `abc_sheet_heldout_battle133_b100.png`:
   Held-out generalization: Route A vs Route B vs Route C at B = 100 controls!
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from ab_c_fitting_experiment import primitives_to_simulator_layers

OUT_DIR = Path(r"D:\ai-cache\sth-cp1-abc")
REPO_ROOT = Path(__file__).resolve().parents[2]


def textbox(name, x, y, w, h, text, size=20, color="#F0E2C2"):
    return {
        "kind": "textbox", "name": name, "coordMode": "center",
        "x": x, "y": y, "w": w, "h": h, "fontSize": size, "color": color, "text": text,
    }


def panel_bg(name, x, y, w, h, color="#1D2436"):
    return {
        "kind": "image", "name": name, "coordMode": "center",
        "x": x, "y": y, "w": w, "h": h, "color": color, "imageId": 100001,
    }


def frame_mask_around(name_prefix: str, cx: float, cy: float, w: float, h: float, pad: float = 110.0, bg: str = "#111622", border: str = "#384768"):
    """Create 4 matte occlusion bars + thin border strips around a panel so oversized edge primitives clip cleanly."""
    hw, hh = w * 0.5, h * 0.5
    bw = 3.0
    return [
        panel_bg(f"{name_prefix}_mT", cx, cy + hh + pad * 0.5, w + pad * 2, pad, bg),
        panel_bg(f"{name_prefix}_mB", cx, cy - hh - pad * 0.5, w + pad * 2, pad, bg),
        panel_bg(f"{name_prefix}_mL", cx - hw - pad * 0.5, cy, pad, h + pad * 2, bg),
        panel_bg(f"{name_prefix}_mR", cx + hw + pad * 0.5, cy, pad, h + pad * 2, bg),
        panel_bg(f"{name_prefix}_bT", cx, cy + hh + bw * 0.5, w + bw * 2, bw, border),
        panel_bg(f"{name_prefix}_bB", cx, cy - hh - bw * 0.5, w + bw * 2, bw, border),
        panel_bg(f"{name_prefix}_bL", cx - hw - bw * 0.5, cy, bw, h + bw * 2, border),
        panel_bg(f"{name_prefix}_bR", cx + hw + bw * 0.5, cy, bw, h + bw * 2, border),
    ]


def build_lumine_abc_sheet(budget: int = 120) -> dict:
    """3 columns (Route A / B / C): Top = Display size, Bottom = 200% Face Zoom (real Simulator render)."""
    cols = [-480, 0, 480]
    disp_y = 175
    disp_scale = 1.08
    zoom_y = -225
    zoom_scale = 2.16

    layers = []
    labels = []

    for col_x, route in zip(cols, ["A", "B", "C"]):
        data = json.loads((OUT_DIR / "fits" / f"lumine_portrait_route{route}_b{budget}.json").read_text(encoding="utf8"))
        w, h = data["width"], data["height"]
        m = data["metricsDesign"]

        # Display panel + clean border mask
        layers.extend(primitives_to_simulator_layers(data["primitives"], w, h, offset_x=col_x, offset_y=disp_y, scale=disp_scale))
        layers.extend(frame_mask_around(f"disp_{route}", col_x, disp_y, w * disp_scale, h * disp_scale, pad=95.0))

        # 200% Face zoom (exact crop window around Face ROI)
        fx0, fy0, fx1, fy1 = 0.44 * w, 0.08 * h, 0.79 * w, 0.31 * h
        fcx, fcy = 0.615 * w, 0.195 * h
        ox = col_x - (fcx - w * 0.5) * zoom_scale
        oy = zoom_y - (h * 0.5 - fcy) * zoom_scale
        zoom_w = (fx1 - fx0) * zoom_scale
        zoom_h = (fy1 - fy0) * zoom_scale
        layers.append(panel_bg(f"zoom_bg_{route}", col_x, zoom_y, zoom_w, zoom_h, data["primitives"][0]["color"]))

        face_local_prims = []
        for p in data["primitives"][1:]:
            if p["type"] == "triangle":
                pts = p["points"]
                xs = [pt[0] for pt in pts]
                ys = [pt[1] for pt in pts]
                if max(xs) < fx0 or min(xs) > fx1 or max(ys) < fy0 or min(ys) > fy1:
                    continue
                clamped = [[min(max(pt[0], fx0), fx1), min(max(pt[1], fy0), fy1)] for pt in pts]
                face_local_prims.append({**p, "points": clamped})
            else:
                px, py, pw, ph = p["cx"], p["cy"], p["w"], p["h"]
                if px + pw * 0.5 < fx0 or px - pw * 0.5 > fx1 or py + ph * 0.5 < fy0 or py - ph * 0.5 > fy1:
                    continue
                if pw > (fx1 - fx0) * 0.95 or ph > (fy1 - fy0) * 0.95:
                    continue
                face_local_prims.append(p)

        layers.extend(primitives_to_simulator_layers(face_local_prims, w, h, offset_x=ox, offset_y=oy, scale=zoom_scale))
        layers.extend(frame_mask_around(f"zoom_{route}", col_x, zoom_y, zoom_w, zoom_h, pad=145.0, border="#496894"))

        labels.append(textbox(
            f"lbl_{route}", col_x, 408, 460, 42,
            f"Route {route} ({data['postPruningCost']}/{budget}) | MAE {m['rgb_mae']:.1f} | Face {m['face_roi_mae']:.1f}",
            size=18, color="#9BEBE0" if route == "B" else ("#F6D588" if route == "C" else "#D8C5B8")
        ))
        labels.append(textbox(
            f"zlbl_{route}", col_x, -68, 440, 34,
            f"Route {route} — 200% Face Zoom (Face MAE {m['face_roi_mae']:.1f})",
            size=16, color="#DCE6F5"
        ))

    layers.extend(labels)
    return {
        "name": f"A/B/C Simulator Sheet - Lumine Portrait (B={budget}, Display + 200% Face Zoom)",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#111622",
        "layers": layers,
    }


def build_two_row_abc_sheet(asset_id: str, title: str, b_low: int, b_high: int, scale: float = 1.62) -> dict:
    """Top row = 60% budget, Bottom row = 100% budget across Routes A / B / C."""
    cols = [-480, 0, 480]
    layers = []
    labels = []
    for row_y, budget, pct in [(175, b_low, "60%"), (-205, b_high, "100%")]:
        for col_x, route in zip(cols, ["A", "B", "C"]):
            data = json.loads((OUT_DIR / "fits" / f"{asset_id}_route{route}_b{budget}.json").read_text(encoding="utf8"))
            w, h = data["width"], data["height"]
            m = data["metricsDesign"]
            layers.extend(primitives_to_simulator_layers(data["primitives"], w, h, offset_x=col_x, offset_y=row_y, scale=scale))
            layers.extend(frame_mask_around(f"m_{budget}_{route}", col_x, row_y, w * scale, h * scale, pad=76.0))
            f_str = f" | Face {m['face_roi_mae']:.1f}" if m.get("face_roi_mae") is not None else ""
            labels.append(textbox(
                f"lbl_{budget}_{route}", col_x, row_y + h * scale * 0.5 + 24, 460, 36,
                f"[{pct} B={budget}] Route {route} ({data['postPruningCost']}) | MAE {m['rgb_mae']:.1f}{f_str}",
                size=16, color="#9BEBE0" if route == "B" else ("#F6D588" if route == "C" else "#D8C5B8")
            ))
    labels.append(textbox("header", 0, 422, 1450, 40, title, size=21, color="#F3E2BA"))
    layers.extend(labels)
    return {
        "name": title,
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#111622",
        "layers": layers,
    }


def build_heldout_abc_sheet(budget: int = 100) -> dict:
    cols = [-480, 0, 480]
    scale = 1.65
    layers = []
    for col_x, route in zip(cols, ["A", "B", "C"]):
        data = json.loads((OUT_DIR / "fits" / f"heldout_battle133_route{route}_b{budget}.json").read_text(encoding="utf8"))
        w, h = data["width"], data["height"]
        m = data["metricsDesign"]
        layers.append(panel_bg(f"bg_{route}", col_x, -15, w * scale + 10, h * scale + 10, "#29324A"))
        layers.extend(primitives_to_simulator_layers(data["primitives"], w, h, offset_x=col_x, offset_y=-15, scale=scale))
        layers.append(textbox(
            f"lbl_{route}", col_x, 355, 460, 44,
            f"Held-Out Route {route} ({data['postPruningCost']}/{budget}) | MAE {m['rgb_mae']:.1f} | Face {m['face_roi_mae']:.1f}",
            size=18, color="#9BEBE0" if route == "B" else ("#F6D588" if route == "C" else "#D8C5B8")
        ))
    layers.append(textbox("header", 0, 415, 1400, 40, "Held-Out Generalization Validation: Lumine Battle133 (Real BeyondSimulator Render)", size=22, color="#F3E2BA"))
    return {
        "name": "Held-Out Battle133 A/B/C Simulator Sheet",
        "canvasId": "pc-16-9",
        "coordMode": "center",
        "backgroundColor": "#111622",
        "layers": layers,
    }


def main():
    sheets = [
        ("abc_sheet_lumine_portrait_b120", build_lumine_abc_sheet(120)),
        ("abc_sheet_starfall_sword", build_two_row_abc_sheet("starfall_sword", "Complex Card Art (Starfall Sword) — A/B/C Real Simulator Comparison", 36, 60, scale=1.62)),
        ("abc_sheet_landscape_v1", build_two_row_abc_sheet("official_landscape", "Battle Scene Landscape / Key Visual (Official v1) — A/B/C Real Simulator Comparison", 27, 45, scale=1.72)),
        ("abc_sheet_heldout_battle133", build_heldout_abc_sheet(100)),
    ]

    jobs = []
    for name, spec in sheets:
        sp = OUT_DIR / f"{name}.spec.json"
        sp.write_text(json.dumps(spec, separators=(",", ":")), encoding="utf8")
        jobs.append({
            "specPath": str(sp),
            "savePath": str(OUT_DIR / f"{name}.save.json"),
            "pngPath": str(OUT_DIR / f"{name}.png"),
        })

    batch = OUT_DIR / "abc_sheets_batch.json"
    batch.write_text(json.dumps(jobs, indent=2), encoding="utf8")

    res = subprocess.run(
        ["node", str(REPO_ROOT / "scripts/art/simulator_render_helper.mjs"), "--batch", str(batch)],
        capture_output=True, text=True, check=True, cwd=str(REPO_ROOT),
    )
    print(res.stdout)


if __name__ == "__main__":
    main()

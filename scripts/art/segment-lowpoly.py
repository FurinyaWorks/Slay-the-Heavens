"""TASK-94 contour adapter; existing V25 exporter places the native shapes.

No stochastic ellipse overlays or texture payload. Budget counts two native
half-triangles per arbitrary facet, matching scripts/v25-battle-scene.mjs.
"""
import argparse
import hashlib
import json
from pathlib import Path
import time
import importlib.util

import cv2
import numpy as np
from PIL import Image
import shapely
from shapely.geometry import Polygon, LineString


def polygons(geometry):
    if geometry.geom_type == 'Polygon':
        yield geometry
    elif hasattr(geometry, 'geoms'):
        for child in geometry.geoms:
            yield from polygons(child)


def _fill_outside_mask(image, mask):
    ys, xs = np.where(mask)
    if len(ys) == 0 or len(ys) == mask.size:
        return image
    _, labels = cv2.distanceTransformWithLabels((~mask).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    idx = np.clip(labels - 1, 0, len(ys) - 1)
    return image[ys[idx], xs[idx]]


def _is_transparent_hole(ring, fg_mask):
    poly = Polygon(ring)
    if poly.area < 4:
        return False
    x0, y0, x1, y1 = poly.bounds
    h, w = fg_mask.shape
    x0, y0 = max(0, int(x0)), max(0, int(y0))
    x1, y1 = min(w, int(x1) + 1), min(h, int(y1) + 1)
    if x1 <= x0 or y1 <= y0:
        return False
    cov = np.zeros((y1 - y0, x1 - x0), dtype='uint8')
    cv2.fillPoly(cov, [np.rint(np.asarray(ring.coords) - [x0, y0]).astype('int32')], 1)
    area_px = int((cov != 0).sum())
    if area_px == 0:
        return False
    bg_px = int(((cov != 0) & (~fg_mask[y0:y1, x0:x1])).sum())
    return bg_px / area_px >= 0.35


def _extract_grid_contours(binary_mask: np.ndarray):
    """Exact pixel-edge contour extraction via 2x+1 grid expansion (zero 1px gaps or thin-stroke loss)."""
    h, w = binary_mask.shape
    ys, xs = np.where(binary_mask > 0)
    if len(ys) == 0:
        return [], None
    m2 = np.zeros((h * 2 + 1, w * 2 + 1), dtype=np.uint8)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            m2[2 * ys + dy, 2 * xs + dx] = 1
    contours, hierarchy = cv2.findContours(m2, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    return contours, hierarchy


def _silhouette_undercoat(image, fg_mask, minimum_area=16):
    """Extract foreground connected-component silhouettes to seal inter-region cracks."""
    contours, hierarchy = _extract_grid_contours(fg_mask.astype('uint8'))
    if hierarchy is None:
        return []
    result = []
    kernel = np.ones((3, 3), dtype='uint8')
    for i, contour in enumerate(contours):
        if hierarchy[0][i][3] != -1 or len(contour) < 3:
            continue
        points = contour[:, 0, :].astype(float) / 2.0
        holes, child = [], hierarchy[0][i][2]
        while child != -1:
            if len(contours[child]) >= 3:
                holes.append(contours[child][:, 0, :].astype(float) / 2.0)
            child = hierarchy[0][child][0]
        polygon = shapely.make_valid(Polygon(points, holes))
        for part in polygons(polygon):
            if part.geom_type != 'Polygon' or part.area < minimum_area:
                continue
            x0, y0, x1, y1 = part.bounds
            x0, y0 = max(0, int(x0)), max(0, int(y0))
            x1, y1 = min(image.shape[1], int(x1) + 1), min(image.shape[0], int(y1) + 1)
            cov = np.zeros((y1 - y0, x1 - x0), dtype='uint8')
            cv2.fillPoly(cov, [np.rint(np.asarray(part.exterior.coords) - [x0, y0]).astype('int32')], 1)
            for ring in part.interiors:
                cv2.fillPoly(cov, [np.rint(np.asarray(ring.coords) - [x0, y0]).astype('int32')], 0)
            comp = (cov != 0) & fg_mask[y0:y1, x0:x1]
            if not comp.any():
                continue
            border = comp & (cv2.erode(comp.astype('uint8'), kernel) == 0)
            pixels = image[y0:y1, x0:x1][border if border.any() else comp]
            luma = 0.2126 * pixels[:, 0] + 0.7152 * pixels[:, 1] + 0.0722 * pixels[:, 2]
            dark_pixels = pixels[luma <= np.percentile(luma, 30)]
            chosen = dark_pixels if len(dark_pixels) > 0 and np.median(luma) < 155 else pixels
            colour = np.rint(np.median(chosen, axis=0)).astype(int).tolist()
            result.append((part, colour))
    return result


def _parse_face_roi(face_roi, width, height):
    if face_roi is None:
        return None
    if isinstance(face_roi, str):
        vals = [float(v.strip()) for v in face_roi.split(',')]
    else:
        vals = [float(v) for v in face_roi]
    if len(vals) != 4:
        raise ValueError('face_roi must contain exactly 4 numbers: x0,y0,x1,y1')
    x0, y0, x1, y1 = vals
    if max(vals) > 1.0:
        x0, y0, x1, y1 = x0 / width, y0 / height, x1 / width, y1 / height
    x0, x1 = max(0.0, min(1.0, x0)), max(0.0, min(1.0, x1))
    y0, y1 = max(0.0, min(1.0, y0)), max(0.0, min(1.0, y1))
    if x1 <= x0 or y1 <= y0:
        raise ValueError(f'Invalid face_roi bounds: {face_roi}')
    return (x0, y0, x1, y1)


def regions(image, colors, minimum_area=16, spatial=10, color_range=24, mask=None, lab_kmeans=False):
    original=image.copy()
    if mask is None:
        image = cv2.pyrMeanShiftFiltering(image, spatial, color_range, maxLevel=1)
        pal = Image.fromarray(image).quantize(colors=colors, method=Image.Quantize.MEDIANCUT,
                                             dither=Image.Dither.NONE)
        labels = np.asarray(pal)
        palette = np.asarray(pal.getpalette(), dtype=np.uint8).reshape(-1, 3)
        unique_labels = np.unique(labels)
    else:
        mask = np.asarray(mask, dtype=bool)
        if not mask.any():
            return []
        filled = _fill_outside_mask(image, mask)
        if lab_kmeans:
            filtered = cv2.bilateralFilter(filled, 5, 22, 3)
            lab = cv2.cvtColor(filtered, cv2.COLOR_RGB2LAB).astype(np.float32)
            feat = lab[mask].copy()
            feat[:, 1] *= 1.8
            feat[:, 2] *= 1.8
            k = max(1, min(colors, len(feat)))
            cv2.setRNGSeed(20261203)
            _, km_labels, _ = cv2.kmeans(
                feat, k, None,
                (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5),
                3, cv2.KMEANS_PP_CENTERS,
            )
            labels = np.full(mask.shape, -1, dtype=np.int32)
            labels[mask] = km_labels.ravel()
            palette = np.zeros((k, 3), dtype=np.uint8)
            for idx in range(k):
                sel = labels == idx
                if sel.any():
                    palette[idx] = np.rint(original[sel].mean(axis=0)).astype(np.uint8)
            unique_labels = [int(v) for v in np.unique(labels) if v >= 0]
        else:
            filtered = cv2.pyrMeanShiftFiltering(filled, spatial, color_range, maxLevel=1) if spatial > 0 else filled
            fg_pixels = filtered[mask]
            n_fg = len(fg_pixels)
            cols = min(n_fg, 4096)
            rows = (n_fg + cols - 1) // cols
            padded = np.zeros((rows * cols, 3), dtype=np.uint8)
            padded[:n_fg] = fg_pixels
            if rows * cols > n_fg:
                padded[n_fg:] = fg_pixels[-1]
            fg_pal = Image.fromarray(padded.reshape(rows, cols, 3)).quantize(
                colors=max(1, min(colors, n_fg)), method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
            pal = Image.fromarray(filtered).quantize(palette=fg_pal, dither=Image.Dither.NONE)
            labels = np.where(mask, np.asarray(pal).astype(np.int32), -1)
            palette = np.asarray(fg_pal.getpalette(), dtype=np.uint8).reshape(-1, 3)
            unique_labels = [int(v) for v in np.unique(labels) if v >= 0]
    result = []
    for label in unique_labels:
        if mask is None:
            contours, hierarchy = cv2.findContours((labels == label).astype('uint8'),
                                                   cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
            coord_scale = 1.0
        else:
            contours, hierarchy = _extract_grid_contours((labels == label).astype('uint8'))
            coord_scale = 0.5
        if hierarchy is None:
            continue
        for i, contour in enumerate(contours):
            if hierarchy[0][i][3] != -1 or len(contour) < 3:
                continue
            points = contour[:, 0, :].astype(float) * coord_scale
            holes, child = [], hierarchy[0][i][2]
            while child != -1:
                if len(contours[child]) >= 3:
                    holes.append(contours[child][:, 0, :].astype(float) * coord_scale)
                child = hierarchy[0][child][0]
            polygon = shapely.make_valid(Polygon(points, holes))
            for part in polygons(polygon):
                if part.geom_type == 'Polygon' and part.area >= minimum_area:
                    # A shared palette label can cover skin, white cloth and lilac
                    # petals in different places. Preserve each connected block's
                    # own source colour instead of assigning their global average.
                    x0,y0,x1,y1=part.bounds
                    x0,y0=max(0,int(x0)),max(0,int(y0))
                    x1,y1=min(image.shape[1],int(x1)+1),min(image.shape[0],int(y1)+1)
                    coverage=np.zeros((y1-y0,x1-x0),dtype='uint8')
                    cv2.fillPoly(coverage,[np.rint(np.asarray(part.exterior.coords)-[x0,y0]).astype('int32')],1)
                    for ring in part.interiors:
                        cv2.fillPoly(coverage,[np.rint(np.asarray(ring.coords)-[x0,y0]).astype('int32')],0)
                    selected=(coverage!=0)&(labels[y0:y1,x0:x1]==label)
                    if mask is not None:
                        selected &= mask[y0:y1,x0:x1]
                    colour=np.rint(original[y0:y1,x0:x1][selected].mean(axis=0)).astype(int).tolist() if selected.any() else palette[label].tolist()
                    result.append((part, colour))
    return result


def _triangle_inside_ratio(points, fg_mask):
    """Fraction of a triangle's area covered by fg_mask (rejects concave-bridging chords)."""
    pts = np.asarray(points, dtype=np.float64)
    h, w = fg_mask.shape
    x0 = max(0, int(np.floor(pts[:, 0].min())))
    y0 = max(0, int(np.floor(pts[:, 1].min())))
    x1 = min(w, int(np.ceil(pts[:, 0].max())) + 1)
    y1 = min(h, int(np.ceil(pts[:, 1].max())) + 1)
    if x1 <= x0 or y1 <= y0:
        return 0.0
    bw, bh = x1 - x0, y1 - y0
    if bw * bh <= 4:
        cy = min(h - 1, max(0, int(round(pts[:, 1].mean()))))
        cx = min(w - 1, max(0, int(round(pts[:, 0].mean()))))
        return 1.0 if fg_mask[cy, cx] else 0.0
    cov = np.zeros((bh, bw), dtype='uint8')
    cv2.fillPoly(cov, [np.rint(pts - [x0, y0]).astype('int32')], 1)
    total = int((cov != 0).sum())
    if total == 0:
        return 1.0
    inside = int(((cov != 0) & fg_mask[y0:y1, x0:x1]).sum())
    return inside / total


def geometry(parts, epsilon, width, height, placement=None, keep_holes=False, character_priority=False, face_box=None, fg_mask=None, min_inside=0.0):
    items = []
    # Paint containing regions first; enclosed eye/flower regions then restore holes.
    # This uses layered opaque native shapes rather than tessellating tiny holes.
    if fg_mask is not None:
        prepared = []
        for polygon, colour in parts:
            if keep_holes:
                kept_interiors = [ring for ring in polygon.interiors if Polygon(ring).area >= 2]
            else:
                kept_interiors = [ring for ring in polygon.interiors if _is_transparent_hole(ring, fg_mask)]
            filled = Polygon(polygon.exterior, kept_interiors)
            prepared.append((filled, polygon.area, colour))
        ordered = sorted(prepared, key=lambda item: (item[0].area, item[1]), reverse=True)
    else:
        ordered = [(polygon, polygon.area, colour) for polygon, colour in sorted(parts, key=lambda part: part[0].area, reverse=True)]
    for polygon, orig_area, colour in ordered:
        x, y = polygon.centroid.coords[0]
        if face_box is not None:
            fx0, fy0, fx1, fy1 = face_box
            face = fx0*width <= x <= fx1*width and fy0*height <= y <= fy1*height
            fw, fh = fx1 - fx0, fy1 - fy0
            head_crown = (fx0 - 0.35*fw)*width <= x <= (fx1 + 0.35*fw)*width and max(0.0, fy0 - 0.75*fh)*height <= y <= (fy1 + 0.2*fh)*height
            importance = 3.5 if face else 1.8 if head_crown else 1
        else:
            face = .32*width < x < .66*width and .28*height < y < .77*height
            flower = .20*width < x < .43*width and y < .36*height
            importance = 3 if face else 1.6 if flower else 1
            if character_priority and not keep_holes:
                r,g,b=colour
                warm=r>g*1.04 and g>b*1.06
                pale=max(colour)-min(colour)<65 and min(colour)>155 and .14*width<x<.85*width
                importance=3 if face else 2.3 if flower else 1.8 if warm or pale else .45
        if orig_area < max(2 if fg_mask is None else 1.5, epsilon*epsilon*.15/importance):
            continue
        # Tiny anti-alias holes must not force four vertices each forever.
        if fg_mask is None:
            polygon = Polygon(polygon.exterior,[ring for ring in polygon.interiors if Polygon(ring).area>=2] if keep_holes else [])
        simple = polygon.simplify(epsilon/importance, preserve_topology=True)
        if simple.geom_type != 'Polygon':
            continue
        if simple.is_empty or simple.area < (1 if fg_mask is None else 0.5):
            continue
        coords = np.asarray(simple.exterior.coords[:-1])
        rgb = '#'+''.join(f'{v:02X}' for v in colour)
        if len(coords) == 4 and not simple.interiors and abs(simple.area-simple.envelope.area) < .01:
            x0, y0, x1, y1 = simple.bounds
            items.append({'type':'rect', 'box':[x0, y0, x1-x0, y1-y0], 'colour':rgb, 'cost':1})
        else:
            for triangle in shapely.constrained_delaunay_triangles(simple).geoms:
                points = list(triangle.exterior.coords)[:-1]
                if fg_mask is not None and min_inside > 0.0:
                    if _triangle_inside_ratio(points, fg_mask) < min_inside:
                        continue
                if placement is None:
                    items.append({'type':'polygon', 'points':points, 'colour':rgb, 'cost':2})
                else:
                    try:
                        placed=placement(points,height)
                    except ValueError as error:
                        if not isinstance(error,placement.Unavailable):
                            raise
                        items.append({'type':'polygon','points':points,'colour':rgb,'cost':2})
                    else:
                        for vertices,transform in placed:
                            items.append({'type':'nativeTriangle','points':vertices,'placement':transform,'colour':rgb,'cost':1})
    return items


def fit(source, output, budgets, colors=80, width=836, triangle_mode='masked',spatial=10,color_range=24,minimum_area=16,face_fraction=.23,character_priority=False,features_source=None,transparent=False,face_roi=None):
    started = time.perf_counter()
    raw = source.read_bytes()
    placement=None
    if triangle_mode=='single-axis':
        spec=importlib.util.spec_from_file_location('native_triangle_placement',Path(__file__).with_name('native-triangle-placement.py'))
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);placement=module.place
    if transparent:
        im = Image.open(source).convert('RGBA')
        height = round(im.height*width/im.width)
        resized = im if im.size == (width, height) else im.resize((width, height), Image.Resampling.LANCZOS)
        rgba = np.asarray(resized)
        image = rgba[:, :, :3].copy()
        fg_mask = rgba[:, :, 3] >= 128
    else:
        im = Image.open(source).convert('RGB')
        height = round(im.height*width/im.width)
        image = np.asarray(im.resize((width,height), Image.Resampling.LANCZOS))
        fg_mask = None
    parsed_face_roi = _parse_face_roi(face_roi, width, height)
    feature_image=image
    if features_source:
        feature_original=Image.open(features_source).convert('RGB')
        assert feature_original.size==im.size, 'Facial reference must use the same registered canvas'
        feature_image=np.asarray(feature_original.resize((width,height),Image.Resampling.LANCZOS))
    parts = regions(image, colors, minimum_area=minimum_area, spatial=spatial, color_range=color_range, mask=fg_mask)
    undercoat_parts = _silhouette_undercoat(image, fg_mask, minimum_area=max(4, minimum_area // 2)) if transparent else []
    feature_parts=[]
    mouth_parts=[]
    from shapely.affinity import translate
    if parsed_face_roi is not None:
        face_rois = [parsed_face_roi]
        face_palette = 10
        face_spatial = 0
        face_color_range = 10
        face_min_area = 2
    else:
        # Same-source local face budget: both eyes/highlights, nose and lip line.
        face_rois=[(.34,.35,.46,.50),(.55,.35,.66,.50),(.465,.61,.54,.65),(.48,.495,.515,.56)]
        if features_source:
            face_rois=[(.343,.36,.46,.50),(.552,.36,.663,.50),(.465,.61,.54,.65),(.475,.48,.52,.58),
                       (.41,.275,.46,.318),(.552,.28,.615,.32)]
        face_palette = 16
        face_spatial = 3
        face_color_range = 24
        face_min_area = 2
    for roi_index,(x0,y0,x1,y1) in enumerate(face_rois):
        left,top,right,bottom=int(x0*width),int(y0*height),int(x1*width),int(y1*height)
        roi_mask = fg_mask[top:bottom,left:right] if fg_mask is not None else None
        for p,c in regions(feature_image[top:bottom,left:right],face_palette,minimum_area=face_min_area,spatial=face_spatial,color_range=face_color_range,mask=roi_mask,lab_kmeans=(transparent and parsed_face_roi is not None)):
            if features_source and parsed_face_roi is None and roi_index>=4 and c[0]>210 and c[1]>170 and c[2]<180:
                continue  # Keep the new hair; transfer the old brow/skin, not old blonde fringe.
            feature_parts.append((translate(p,xoff=left,yoff=top),c))
    if not transparent and parsed_face_roi is None:
        # The source lip is subpixel-thin at half resolution: a contour area filter
        # would discard it. Trace the actual dark source line and retain its width.
        x0,y0,x1,y1=int(.47*width),int(.615*height),int(.535*width),int(.645*height)
        crop=feature_image[y0:y1,x0:x1]
        dark=((crop[:,:,0]<205)&(crop[:,:,1]<175)&(crop[:,:,2]<150)).astype('uint8')
        contours,_=cv2.findContours(dark,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
        for contour in contours:
            if len(contour)<2:
                continue
            points=contour[:,0,:].astype(float)+[x0,y0]
            line=LineString(points).buffer(.4,cap_style='square',join_style='mitre').simplify(.25)
            colour=np.median(crop[dark.astype(bool)],axis=0).astype(int).tolist()
            mouth_parts.extend((p,colour) for p in polygons(line))
    base = None if transparent else '#'+''.join(f'{int(v):02X}' for v in np.median(image.reshape(-1,3),axis=0))
    output.mkdir(parents=True, exist_ok=True)
    common = {'sourceSha256':hashlib.sha256(raw).hexdigest(), 'sourceSize':list(im.size),
              'width':width, 'height':height, 'colors':colors, 'regions':len(parts),
              'algorithm':'Pillow median-cut / OpenCV CCOMP / Shapely constrained triangulation / V25 half-triangles',
              'fitterSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              'triangleMode':triangle_mode,
              'transparent':transparent,
              'componentColour':'mean of original source pixels within each connected palette block',
              'featuresSourceSha256':hashlib.sha256(features_source.read_bytes()).hexdigest() if features_source else None,
              'characterPriority':character_priority,
              'segmentation':{'meanShiftSpatial':spatial,'meanShiftColor':color_range,'minimumRegionArea':minimum_area,
                              'facePalette':face_palette,'faceSpatial':face_spatial,'faceMinimumArea':face_min_area,'faceFraction':face_fraction},
              'versions':{'opencv':cv2.__version__,'shapely':shapely.__version__,'numpy':np.__version__}}
    results = []
    def choose(region_parts, allowance, keep_holes=False, min_inside=0.0):
        if not region_parts or allowance <= 0:
            return [], 400.0
        lo, hi = .08, 400.
        for _ in range(17):
            mid = (lo+hi)/2
            items = geometry(region_parts,mid,width,height,placement,keep_holes,character_priority,face_box=parsed_face_roi,fg_mask=fg_mask,min_inside=min_inside)
            if sum(item['cost'] for item in items) > allowance:
                lo=mid
            else:
                hi=mid
        return geometry(region_parts,hi,width,height,placement,keep_holes,character_priority,face_box=parsed_face_roi,fg_mask=fg_mask,min_inside=min_inside),hi
    for budget in budgets:
        mouth_items=geometry(mouth_parts,.08,width,height,placement,face_box=parsed_face_roi,fg_mask=fg_mask)
        local_allowance=round(budget*face_fraction)
        feature_keep_holes = parsed_face_roi is None and not transparent
        feature_items,feature_epsilon=choose(feature_parts,local_allowance,keep_holes=feature_keep_holes,min_inside=0.55 if transparent else 0.0)
        if transparent:
            bases=[]
            undercoat_allowance = max(32, round(budget * 0.16))
            undercoat_items, _ = choose(undercoat_parts, undercoat_allowance, keep_holes=False, min_inside=0.72)
        else:
            undercoat_items=[]
            bases=[{'type':'rect','box':[0,0,width,height],'colour':base}]
            if character_priority:
                sky=np.concatenate([image[:int(.18*height),:int(.13*width)].reshape(-1,3),image[:int(.18*height),int(.87*width):].reshape(-1,3)])
                greens=image[(image[:,:,1]>image[:,:,0]*1.08)&(image[:,:,1]>image[:,:,2]*1.2)]
                rgb=lambda values:'#'+''.join(f'{int(v):02X}' for v in np.median(values,axis=0))
                bases=[{'type':'rect','box':[0,0,width,height],'colour':rgb(sky)},
                       {'type':'rect','box':[0,height*.28,width,height*.72],'colour':rgb(greens)}]
        used_cost = len(bases) + sum(s['cost'] for s in undercoat_items + feature_items + mouth_items)
        items,hi=choose(parts,budget-used_cost,min_inside=0.55 if transparent else 0.0)
        items = [*undercoat_items, *items, *feature_items, *mouth_items]
        count = len(bases)+sum(item.pop('cost') for item in items)
        assert count<=budget, 'Cannot satisfy actual native-image budget'
        pack = {**common,'budget':budget,'nativeImages':count,'epsilon':hi,
                'faceRois':face_rois,'faceAllowance':local_allowance,'faceEpsilon':feature_epsilon,
                'shapes':[*bases,*items]}
        (output/f'budget-{budget}.json').write_text(json.dumps(pack,separators=(',',':'))+'\n',encoding='utf8')
        results.append({key:pack[key] for key in ['budget','nativeImages','epsilon']})
        print(json.dumps(results[-1]),flush=True)
    (output/'fit-receipt.json').write_text(json.dumps({**common,'results':results,'fitSeconds':time.perf_counter()-started},indent=2)+'\n')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--budgets',type=int,nargs='+',default=[400,800,1600,3200])
    parser.add_argument('--colors',type=int,default=80)
    parser.add_argument('--width',type=int,default=836)
    parser.add_argument('--triangle-mode',choices=['masked','single-axis'],default='masked')
    parser.add_argument('--spatial',type=int,default=10)
    parser.add_argument('--range',type=int,default=24,dest='color_range')
    parser.add_argument('--minimum-area',type=int,default=16)
    parser.add_argument('--face-fraction',type=float,default=.23)
    parser.add_argument('--character-priority',action='store_true')
    parser.add_argument('--features-source',type=Path)
    parser.add_argument('--transparent',action='store_true')
    parser.add_argument('--face-roi',type=str,default=None,help='Face ROI as x0,y0,x1,y1 (normalized 0..1 or pixels)')
    args=parser.parse_args()
    fit(args.source,args.output,args.budgets,args.colors,args.width,args.triangle_mode,args.spatial,args.color_range,args.minimum_area,args.face_fraction,args.character_priority,args.features_source,args.transparent,args.face_roi)

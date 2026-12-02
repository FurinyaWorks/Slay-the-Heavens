#!/usr/bin/env node
/**
 * Reusable BeyondSimulator renderer helper for CP1 Art Production & Fitting.
 *
 * Accepts a declarative UI control tree (or batch of specs) and renders REAL
 * BeyondSimulator PNG screenshots via qxqy_project_open + qxqy_studio_play +
 * qxqy_studio_play_screenshot.
 *
 * Coordinate convention in specs:
 * - If coordMode === 'top-left' (default for image-space specs):
 *   x, y are top-left pixel coordinates in [0..designWidth] x [0..designHeight],
 *   with y going DOWN. Automatically mapped to Simulator center-origin (+y UP)
 *   and scaled into target canvas (default pc-16-9 = 1600x900).
 * - If coordMode === 'center':
 *   x, y are already center-origin Simulator coordinates (+x right, +y up).
 * - Shapes/children are listed back-to-front (painter's order); this helper
 *   reverses sibling order to match BeyondSimulator's front-to-back authoring tree.
 *
 * Also supports converting arbitrary triangles (`type: 'triangle', points: [[x0,y0],[x1,y1],[x2,y2]]`)
 * into two native half-masked `100003` right triangles (matching v25-battle-scene.mjs),
 * or single-axis native triangles if `placement` is provided.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

function openBridge(workspaceDir) {
  const entry = resolve(
    process.env.ART_LAB_MCP_ENTRY ||
      '.artifacts/art-lab-runtime/node_modules/beyond-simulator-mcp/dist/index.js'
  );
  if (!existsSync(entry)) {
    throw new Error('Simulator missing under .artifacts/art-lab-runtime');
  }
  const p = spawn(process.execPath, [entry, '--workspace', workspaceDir], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  let id = 0;
  const pending = new Map();
  const fail = (error) => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    pending.clear();
  };
  p.on('error', fail);
  p.on('exit', (code, signal) => fail(new Error(`Simulator exited: ${code ?? signal}`)));
  createInterface({ input: p.stdout }).on('line', (line) => {
    let r;
    try {
      r = JSON.parse(line);
    } catch {
      return fail(new Error('Invalid simulator JSON-RPC response'));
    }
    const waiting = pending.get(r.id);
    if (!waiting) return;
    pending.delete(r.id);
    clearTimeout(waiting.timer);
    r.error ? waiting.reject(new Error(JSON.stringify(r.error))) : waiting.accept(r.result);
  });
  const request = (method, params) =>
    new Promise((accept, reject) => {
      const n = ++id;
      const timer = setTimeout(() => {
        pending.delete(n);
        reject(new Error(`Simulator request timed out: ${method}`));
        p.kill();
      }, 60000);
      pending.set(n, { accept, reject, timer });
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n');
    });
  return {
    request,
    call: async (name, args) => {
      const r = await request('tools/call', { name, arguments: args });
      if (r.isError) throw new Error(JSON.stringify(r));
      return r;
    },
    close: () => p.kill(),
  };
}

const SEED_PATH = resolve('experiments/art-tech-lab/seed.save.json');

export function packRgba(hex, opacity = 1) {
  let clean = (hex || '#ffffff').replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  let alpha = Math.max(0, Math.min(255, Math.round((opacity ?? 1) * 255)));
  let rgbHex = clean;
  if (clean.length === 8) {
    alpha = parseInt(clean.slice(0, 2), 16);
    rgbHex = clean.slice(2);
  }
  const rgb = parseInt(rgbHex, 16) >>> 0;
  return (((alpha & 0xff) << 24) | (rgb & 0xffffff)) >>> 0;
}

/**
 * Convert an arbitrary triangle (in center-origin +y-up coordinates) into 2 native
 * half-masked `100003` right triangles (matching scripts/v25-battle-scene.mjs).
 */
export function triangleToNativeHalves(ptsCenter, color, opacity = 1, edgeBleed = 0.55, baseName = 'tri') {
  const sides = ptsCenter.map((a, i) => {
    const b = ptsCenter[(i + 1) % 3];
    return { i, len: Math.hypot(a[0] - b[0], a[1] - b[1]) };
  });
  const edge = sides.sort((a, b) => b.len - a.len)[0].i;
  const b = ptsCenter[edge];
  const c = ptsCenter[(edge + 1) % 3];
  const a = ptsCenter[(edge + 2) % 3];
  const dx = c[0] - b[0];
  const dy = c[1] - b[1];
  const denom = dx * dx + dy * dy;
  if (denom < 1e-9) return [];
  const t = ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / denom;
  const foot = [b[0] + dx * t, b[1] + dy * t];

  const halves = [];
  const makeHalf = (end, idx) => {
    const ux = end[0] - foot[0];
    const uy = end[1] - foot[1];
    const width = Math.hypot(ux, uy);
    const height = Math.hypot(a[0] - foot[0], a[1] - foot[1]);
    if (width < 0.15 || height < 0.15) return;
    const crossVal = ux * (a[1] - foot[1]) - uy * (a[0] - foot[0]);
    const sign = crossVal >= 0 ? 1 : -1;
    const pad = edgeBleed;
    const ox = foot[0] - (ux / width) * pad + (uy / width) * sign * pad;
    const oy = foot[1] - (uy / width) * pad - (ux / width) * sign * pad;
    const rotZ = (Math.atan2(uy, ux) * 180) / Math.PI;
    halves.push({
      kind: 'image',
      name: `${baseName}_h${idx}`,
      coordMode: 'center',
      x: ox,
      y: oy,
      w: (width + pad * 2.5) * 2,
      h: height + pad * 2.5,
      color,
      opacity,
      imageId: 100003,
      pivot: [0.5, 0],
      rotation: rotZ,
      scale: [1, sign],
      fill: { shape: 'horizontal', from: 'right', amount: 0.5 },
    });
  };
  makeHalf(b, 0);
  makeHalf(c, 1);
  return halves;
}

const CANVAS_DIMS = {
  'pc-16-9': [1600, 900],
  'pc-21-9': [2100, 900],
  'mobile-16-9': [1600, 900],
};

/**
 * Compile a declarative spec into a BeyondSimulator `.save.json` object.
 */
export function buildSaveFromSpec(spec) {
  const save = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  const canvasId = spec.canvasId || 'pc-16-9';
  const [canvasW, canvasH] = CANVAS_DIMS[canvasId] || [1600, 900];
  save.assets.server.canvasId = canvasId;
  save.meta.name = spec.name || 'CP1 Art Render';

  const root = save.assets.server.root.children[0];
  const samples = Object.fromEntries(root.children.map((n) => [n.kind, n]));
  root.children = [];
  root.name = spec.rootName || 'ArtRoot';
  root.scriptMappingIds = [];
  save.assets.scripts = [];
  save.assets.server.selectedId = root.id;

  let seq = 1000;
  const designW = spec.designWidth || canvasW;
  const designH = spec.designHeight || canvasH;
  const scaleX = spec.fitScale ?? (canvasW / designW);
  const scaleY = spec.fitScale ?? (canvasH / designH);
  const defaultCoordMode = spec.coordMode || 'center';

  const toCenter = (x, y, coordMode) => {
    if (coordMode === 'center') return [x, y];
    return [(x - designW / 2) * scaleX, (designH / 2 - y) * scaleY];
  };

  function makeNode(item, parent, inheritedCoordMode) {
    const mode = item.coordMode || inheritedCoordMode;
    // Expand arbitrary triangle into 2 native half-masked 100003 images
    if (item.type === 'triangle' && Array.isArray(item.points) && item.points.length === 3) {
      const ptsCenter = item.points.map(([px, py]) => toCenter(px, py, mode));
      const halves = triangleToNativeHalves(
        ptsCenter,
        item.color || item.colour || '#ffffff',
        item.opacity ?? 1,
        item.edgeBleed ?? 0.55,
        item.name || 'tri'
      );
      for (const h of halves) makeNode(h, parent, 'center');
      return null;
    }

    const kind = item.kind || 'image';
    const template = kind === 'container' ? root : samples[kind];
    if (!template) throw new Error(`Unsupported Simulator control kind: ${kind}`);
    const n = structuredClone(template);
    n.children = [];
    n.id = 'cp1_' + (++seq);
    n.guid = 1074000000 + seq;
    n.name = item.name || n.id;
    n.scriptMappingIds = [];
    if (kind === 'container') n.isRootContainer = false;

    let cx, cy, w, h;
    if (mode === 'top-left') {
      const rx = item.x ?? 0;
      const ry = item.y ?? 0;
      const rw = item.w ?? 0;
      const rh = item.h ?? 0;
      // If item specifies center-anchored box vs top-left corner:
      // In top-left mode, (x, y) is top-left unless item.isCenter is true.
      const centerX = item.isCenter ? rx : rx + rw / 2;
      const centerY = item.isCenter ? ry : ry + rh / 2;
      [cx, cy] = toCenter(centerX, centerY, 'top-left');
      w = rw * scaleX;
      h = rh * scaleY;
    } else {
      cx = item.x ?? 0;
      cy = item.y ?? 0;
      w = item.w ?? 0;
      h = item.h ?? 0;
    }

    const pivot = item.pivot || [0.5, 0.5];
    const scale = item.scale || [1, 1];
    const rot = typeof item.rotation === 'number'
      ? { x: 0, y: 0, z: item.rotation }
      : (item.rotation || { x: 0, y: 0, z: 0 });

    for (const t of Object.values(n.transformByPlatform)) {
      t.offset = { x: cx, y: cy };
      t.size = { x: w, y: h };
      t.anchorMin = { x: 0.5, y: 0.5 };
      t.anchorMax = { x: 0.5, y: 0.5 };
      t.pivot = { x: pivot[0], y: pivot[1] };
      t.scale = { x: scale[0], y: scale[1], z: 1 };
      t.rotation = { x: rot.x ?? 0, y: rot.y ?? 0, z: rot.z ?? 0 };
    }

    if (kind === 'image') {
      n.imageId = item.imageId ?? item.image ?? 100001;
      n.imageColor = packRgba(item.color || item.colour || '#ffffff', item.opacity ?? 1);
      if (item.fill) {
        n.enableFill = true;
        n.fillType = item.fill.shape === 'vertical' ? 'Vertical' : 'Horizontal';
        if (item.fill.from) {
          const f = String(item.fill.from);
          const cap = f.charAt(0).toUpperCase() + f.slice(1).toLowerCase();
          if (n.fillType === 'Horizontal') n.fillHorizontalType = cap;
          else n.fillVerticalType = cap;
        }
        n.fillAmount = item.fill.amount ?? 0.5;
      }
      if (item.softEdge) {
        n.enableSoftEdge = true;
        n.softEdgeMode = item.softEdge.mode || 'Percentage';
        n.softEdgeWidthX = item.softEdge.widthX ?? 8;
        n.softEdgeWidthY = item.softEdge.widthY ?? 8;
      }
    } else if (kind === 'textbox') {
      Object.assign(n, {
        text: item.text ?? item.name ?? '',
        fontSize: item.fontSize ?? 20,
        minimumFontSize: item.minimumFontSize ?? item.fontSize ?? 20,
        fontColor: packRgba(item.color || item.colour || '#ffffff', item.opacity ?? 1),
        bgColor: item.bgColor ? packRgba(item.bgColor, item.bgOpacity ?? 1) : 0,
        enableOutline: Boolean(item.outlineColor),
        outlineColor: item.outlineColor ? packRgba(item.outlineColor, 1) : 0,
        horizontalAlignment: item.horizontalAlignment || 'Middle',
        verticalAlignment: item.verticalAlignment || 'Middle',
      });
    }

    parent.children.push(n);
    if (Array.isArray(item.children)) {
      for (const child of item.children) {
        makeNode(child, n, mode);
      }
    }
    return n;
  }

  if (spec.backgroundColor) {
    makeNode({
      kind: 'image',
      name: '_canvas_bg',
      coordMode: 'center',
      x: 0,
      y: 0,
      w: canvasW + 40,
      h: canvasH + 40,
      color: spec.backgroundColor,
      opacity: 1,
      imageId: 100001,
    }, root, 'center');
  }

  const items = spec.layers || spec.children || [];
  for (const item of items) {
    makeNode(item, root, defaultCoordMode);
  }

  // Reverse sibling order: spec is back-to-front; Simulator authoring tree is front-to-back.
  function reverseLayers(node) {
    for (const c of node.children) reverseLayers(c);
    node.children.reverse();
  }
  reverseLayers(root);

  let imageControls = 0;
  let totalControls = 0;
  function countTree(node) {
    totalControls++;
    if (node.kind === 'image') imageControls++;
    for (const c of node.children) countTree(c);
  }
  countTree(root);

  return { save, stats: { totalControls, imageControls } };
}

/**
 * Render one or more jobs through a single BeyondSimulator session.
 * Each job: { spec, savePath, pngPath, canvasId?, extraDevices?: [{canvasId, pngPath}] }
 */
export async function renderSpecsInSimulator(jobs, { workspaceDir } = {}) {
  const firstSave = resolve(jobs[0].savePath);
  const ws = resolve(workspaceDir || dirname(firstSave));
  mkdirSync(ws, { recursive: true });
  const b = openBridge(ws);
  const unpack = (r) => r.structuredContent ?? JSON.parse(r.content.find((c) => c.type === 'text').text);
  const results = [];
  try {
    await b.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'cp1-art-render', version: '1.0' },
    });

    for (const job of jobs) {
      const { save, stats } = buildSaveFromSpec(job.spec);
      const absSave = resolve(job.savePath);
      mkdirSync(dirname(absSave), { recursive: true });
      mkdirSync(dirname(job.pngPath), { recursive: true });
      writeFileSync(absSave, JSON.stringify(save));

      const relSave = relative(ws, absSave).replace(/\\/g, '/');
      if (relSave.startsWith('..') || isAbsolute(relSave)) {
        throw new Error(`savePath ${absSave} must be inside workspaceDir ${ws}`);
      }
      const open = unpack(await b.call('qxqy_project_open', { path: relSave }));
      const handle = open.handle;
      await b.call('qxqy_studio_play', { handle, action: 'start' });

      const targetCanvas = job.canvasId || job.spec.canvasId || 'pc-16-9';
      if (targetCanvas !== 'pc-16-9') {
        await b.call('qxqy_studio_play', { handle, action: 'device', args: { canvasId: targetCanvas } });
      }

      const shotRes = await b.call('qxqy_studio_play_screenshot', { handle });
      const pic = shotRes.content.find((c) => c.type === 'image');
      if (!pic) throw new Error(`No screenshot returned for ${job.pngPath}`);
      writeFileSync(job.pngPath, Buffer.from(pic.data, 'base64'));
      const receiptText = shotRes.content.find((c) => c.type === 'text')?.text || '{}';
      const receipt = JSON.parse(receiptText);

      const extraReceipts = [];
      for (const extra of job.extraDevices || []) {
        await b.call('qxqy_studio_play', { handle, action: 'device', args: { canvasId: extra.canvasId } });
        const er = await b.call('qxqy_studio_play_screenshot', { handle });
        const epic = er.content.find((c) => c.type === 'image');
        if (!epic) throw new Error(`No extra screenshot for ${extra.pngPath}`);
        mkdirSync(dirname(extra.pngPath), { recursive: true });
        writeFileSync(extra.pngPath, Buffer.from(epic.data, 'base64'));
        extraReceipts.push({
          canvasId: extra.canvasId,
          pngPath: extra.pngPath,
          assetWarnings: JSON.parse(er.content.find((c) => c.type === 'text')?.text || '{}').assetWarnings || [],
        });
      }

      results.push({
        savePath: job.savePath,
        pngPath: job.pngPath,
        stats,
        assetWarnings: receipt.assetWarnings || [],
        extraReceipts,
      });
    }
  } finally {
    b.close();
  }
  return results;
}

// CLI entry: node scripts/art/simulator_render_helper.mjs <spec.json> <out.png> [save.json] [canvasId]
// Or batch mode: node scripts/art/simulator_render_helper.mjs --batch <jobs.json>
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args[0] === '--batch') {
    const batch = JSON.parse(readFileSync(args[1], 'utf8'));
    const jobs = batch.map((j) => ({
      ...j,
      spec: j.spec || JSON.parse(readFileSync(j.specPath, 'utf8')),
    }));
    const res = await renderSpecsInSimulator(jobs);
    console.log(JSON.stringify(res, null, 2));
  } else {
    const specPath = args[0];
    const pngPath = args[1];
    const savePath = args[2] || pngPath.replace(/\.png$/i, '.save.json');
    const canvasId = args[3];
    const spec = JSON.parse(readFileSync(specPath, 'utf8'));
    const res = await renderSpecsInSimulator([{ spec, savePath, pngPath, canvasId }]);
    console.log(JSON.stringify(res[0], null, 2));
  }
}

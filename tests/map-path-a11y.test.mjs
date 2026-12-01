import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const over = (fg, bg, a) => '#' + [1, 3, 5].map(i => Math.round(parseInt(fg.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');

test('map node and path states follow STS hierarchy with WCAG 1.4.11 contrast', () => {
  const theme = JSON.parse(readFileSync('data/presentation/ui_theme.json','utf8'));
  const {node, mapCanvas} = theme.color, v = theme.layout.map.presentation, bg = mapCanvas.field;
  const locked = ratio(mapCanvas.far, bg), visited = ratio(mapCanvas.visited, bg);
  for (const ink of Object.values(mapCanvas.kind)) assert.ok(ratio(ink, bg) > Math.max(locked, 4.5), ink);
  assert.ok(locked >= 3 && visited >= 4.5 && visited > locked + 2, 'locked recessive, visited distinct');
  const future = ratio(over(node.path, bg, v.futureOpacity), bg);
  const next = ratio(over(node.reachable, bg, v.nextOpacity), bg);
  const taken = ratio(over(node.pathTaken, bg, v.takenOpacity), bg);
  assert.ok(future >= 2 && future < locked && next >= 4.5 && taken >= 4.5 && next > future * 3 && taken > future * 3, `${future} ${next} ${taken}`);
  assert.ok(v.lockedOpacity < 1 && ratio(over(mapCanvas.far, bg, v.lockedOpacity), bg) >= 3, 'locked opacity keeps 3:1');
  assert.ok(v.farLockedOpacity < v.lockedOpacity && v.farFutureOpacity < v.futureOpacity, 'far map recedes past near map');
  assert.ok(ratio(over(node.reachable, bg, v.nextOpacity), bg) > ratio(over(node.path, bg, v.farFutureOpacity), bg) * 6, 'next routes dominate far routes');
  assert.ok(v.pathWidth >= 3);
  assert.match(readFileSync('src/lua/abyss_map_ui.lua','utf8'), /next = pathColour\(Theme\.color\.node\.reachable/);
});

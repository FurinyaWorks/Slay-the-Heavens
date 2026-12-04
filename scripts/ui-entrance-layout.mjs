// Group motion after styling, so skins, templates and artwork retain their original anchors.
const children = node => node?.controls ?? node?.children ?? [];
const child = (node, name) => children(node).find(control => control.name === name);

function shopLayers(nodePanel, theme) {
  const shelf = child(nodePanel, 'shopView');
  const followsPreviousRug = control => /^(removal|relic|potion)/.test(control.name);
  const goods = shelf.children.filter(followsPreviousRug);
  shelf.children = shelf.children.filter(control => !followsPreviousRug(control));
  shelf.children.splice(shelf.children.findIndex(control => control.name === 'detail'), 0,
    { name: 'goods', kind: 'container', size: [...theme.canvas.base], visible: false, children: goods });
}

function selectionLayers(stage, theme, slots) {
  const character = child(stage, 'characterPanel');
  const details = child(character, 'details');
  const infoNames = new Set(['name', 'stats', 'gold', 'v25Story', 'v25HealthIcon', 'v25GoldIcon',
    'relicTag', 'relic', 'relicText', 'v25RelicIcon', 'deckRule', 'deckTitle', 'deckSummary']);
  const info = details.children.filter(control => infoNames.has(control.name));
  details.children = details.children.filter(control => !infoNames.has(control.name));
  details.children.push({ name: 'infoMotion', kind: 'container', size: [...theme.canvas.base],
    children: Array.from({ length: slots }, (_, i) => ({
      name: 'info' + (i + 1), kind: 'container', size: [...theme.canvas.base],
      visible: false, children: structuredClone(info),
    })),
  });
  child(character, 'confirm').visible = false;
  child(character, 'cancel').visible = false;
  for (const hostName of ['lumineSelectionBackground', 'ineffaSelectionForeground']) {
    const nativeArtwork = child(character, hostName);
    if (nativeArtwork && !child(nativeArtwork, 'figure')) nativeArtwork.children.push({
      name: 'figure', kind: 'container', position: [0, 0], size: [...theme.canvas.base],
      visible: false, children: [],
    });
  }
  const selectionBackground = child(character, 'v25Background');
  if (child(selectionBackground ?? {}, 'landscape')) selectionBackground.children.push({
    name: 'selectionShade', kind: 'image', position: [0, 0], size: [...theme.canvas.base],
    image: theme.image.rect, colour: '#000000', visible: false,
  });
}

export function attachEntranceLayers(stage, theme, slots = 8) {
  shopLayers(child(stage, 'nodePanel'), theme);
  const count = slots === 1 ? 1 : typeof slots === 'boolean' ? (slots ? 2 : 8) : Math.max(2, slots);
  selectionLayers(stage, theme, count);
}

function trimTransparentSelectionHit(box) {
  const hit = child(box, 'hit');
  // The official roster draws outside the preset. Keep the preset's native
  // input surface and state targets while dropping obsolete hidden artwork.
  for (const state of hit.children) {
    // The portrait owner reads the bust size and can adapt its visibility.
    state.children = state.children.filter(control => control.name === 'bust' || control.visible !== false ||
      !['image', 'text'].includes(control.kind) || control.children?.length ||
      control.raycastTarget === true || control.focusable === true);
  }
}

export function trimReleaseSelection(stage, ineffaCharacter) {
  const panel = child(stage, 'characterPanel');
  const elements = child(panel, 'elements');
  trimTransparentSelectionHit(child(panel, 'traveler'));
  if (ineffaCharacter) trimTransparentSelectionHit(child(elements, 'element3'));
  const unavailable = new Set(['hutao', 'arlecchino', 'furina', 'raiden', 'silent', 'watcher']);
  const inactive = ['character1', 'character2', 'character3', 'character4'].map(name => child(panel, name));
  inactive.push(child(elements, 'element2'), child(elements, 'element4'));
  if (!ineffaCharacter) {
    unavailable.add('defect');
    inactive.push(child(elements, 'element3'));
  }
  // Preserve the paths used by common input wiring. Release admission keeps these hits disabled.
  for (const box of inactive) {
    const hit = child(box, 'hit');
    box.visible = false;
    box.children = [hit];
    hit.enabled = false;
    // The native preset resolves state references even for disabled buttons.
    for (const state of hit.children) state.children = [];
  }
  const themes = child(panel, 'themes');
  themes.children = themes.children.filter(control => !unavailable.has(control.name));
  const portraits = child(child(panel, 'details'), 'portraits');
  portraits.children = portraits.children.filter(control => !unavailable.has(control.name.replace(/^traveler_/, '')));
}

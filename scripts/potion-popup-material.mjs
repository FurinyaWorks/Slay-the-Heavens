export const potionPopupTemplate = 'AbyssPotionPopupContent';
const child = (node, name) => (node.children ?? node.controls ?? []).find(part => part.name === name);

export function preparePotionPopupMaterial(layout, templates) {
  const stage = child(layout, 'stage');
  const battle = child(child(child(stage, 'battlePanel'), 'potionHelp'), 'potionPopup');
  const run = child(stage, 'potionPanel');
  const {name, ...source} = battle;
  const {name: runName, ...copy} = run;
  if (JSON.stringify(source) !== JSON.stringify(copy) || source.visible !== false || source.children.length !== 9)
    throw new Error(`Native potion popup copies differ: ${name}, ${runName}`);
  // Both authored hosts retain their original affine frame and sibling order.
  templates.push({name: potionPopupTemplate, kind: 'container', position: [0, 0], size: source.size,
    children: source.children});
  battle.children = [];
  run.children = [];
}

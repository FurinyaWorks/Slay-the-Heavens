import {isDeepStrictEqual} from 'node:util';
import {choiceActionStates} from './character-ui-layout.mjs';

const prefix = 'AbyssExitDialog_';
const buttons = ['cancel', 'confirm'];
const legacy = ['border', 'plate'];
const artworkPath = (button, state) => ['exitPanel', button, 'hit', state, 'roundedButton'];
const templateName = (button, state) => prefix + (state === 'disabled' ? state : button + '_' + state);
const child = (node, name) => node.children.find(control => control.name === name);

export const isExitDialogMaterial = name => name.startsWith(prefix);

export function prepareExitDialogMaterials(stage, templates) {
  const materials = new Map();
  for (const button of buttons) for (const state of choiceActionStates) {
    const path = artworkPath(button, state);
    const face = path.slice(0, -1).reduce(child, stage);
    const artwork = path.reduce(child, stage);
    if (artwork?.kind !== 'container' || artwork.children?.length !== 2 ||
        artwork.children.some(layer => layer.kind !== 'container' || layer.children?.length !== 6 ||
          layer.children.some(piece => piece.kind !== 'image' || piece.children?.length || piece.focusable || piece.raycastTarget !== false))) {
      throw Error('Unexpected Exit dialog artwork ' + path.join('/'));
    }
    for (const name of legacy) {
      const image = child(face, name);
      if (image?.kind !== 'image' || image.visible !== false || image.children?.length) {
        throw Error('Exit dialog fallback can render ' + path.join('/') + '/' + name);
      }
    }
    const name = templateName(button, state);
    const template = {...artwork, name};
    if (!materials.has(name)) materials.set(name, template);
    if (!isDeepStrictEqual(template, materials.get(name))) throw Error('Shared Exit dialog artwork differs ' + name);
    face.children = face.children.filter(control => !legacy.includes(control.name));
    artwork.children = [];
  }
  templates.push(...materials.values());
}

export function bindExitDialogMaterials(part) {
  return {groups: buttons.flatMap(button => choiceActionStates.map(state => ({
    path: artworkPath(button, state), parts: [part(templateName(button, state))], waitForChildren: true,
  })))};
}

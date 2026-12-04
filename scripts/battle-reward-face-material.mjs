import {isDeepStrictEqual} from 'node:util';
import {stsRewardRowNames} from './sts-reward-row-layout.mjs';

const child = (node, name) => node?.children?.find(part => part.name === name);
const states = ['normal', 'hover', 'pressed', 'disabled'];

export const rewardFaceTemplateNames = Object.fromEntries(states.map(state =>
  [state, 'AbyssRewardFace' + state[0].toUpperCase() + state.slice(1)]));

export function prepareBattleRewardFaces(battle, templates) {
  const potions = child(battle, 'potionHelp');
  const byState = new Map();
  for (const name of stsRewardRowNames) {
    const button = child(battle, name) ?? child(potions, name);
    for (const state of states) {
      const host = child(child(button, state), 'stsRewardFace');
      if (!host || host.children.length !== 6 || host.children.some(part => part.kind !== 'image' || part.children?.length))
        throw new Error(`Unexpected reward contour ${name}/${state}`);
      const shape = {name: rewardFaceTemplateNames[state], kind: 'container', size: host.size, children: host.children};
      const reference = byState.get(state);
      if (!reference) byState.set(state, structuredClone(shape));
      else if (!isDeepStrictEqual(reference, shape)) throw new Error(`Reward contour geometry differs ${name}/${state}`);
      host.children = [];
    }
  }
  templates.push(...byState.values());
}

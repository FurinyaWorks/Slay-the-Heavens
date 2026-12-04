const child = (node, name) => node?.children?.find(part => part.name === name);

function removeParts(node, names, hiddenOwner = false) {
  for (const name of names) {
    const part = child(node, name);
    if (!part || (!hiddenOwner && part.visible !== false))
      throw new Error(`Battle HUD part is not permanently hidden: ${node.name}/${name}`);
  }
  node.children = node.children.filter(part => !names.includes(part.name));
}

function removePresetParts(button, names, hiddenOwner) {
  for (const state of button.children) removeParts(state, names, hiddenOwner);
}

export function trimDormantBattleHud(battle, potionCount) {
  const potions = child(battle, 'potionHelp');
  for (let slot = 1; slot <= potionCount; slot++) {
    const help = child(potions, `potionHelp${slot}`);
    // renderPotions always hides the legacy help receiver. It still updates
    // each state's plate and label; the actual bottles own visible help input.
    if (help?.visible !== false) throw new Error(`Battle potion help ${slot} became visible`);
    removePresetParts(help, ['border', 'bottle'], true);

    const bottle = child(battle, `potion${slot}`) ?? child(potions, `potion${slot}`);
    removePresetParts(bottle, ['border']);
    // The approved silhouette and mobile layout use dashes/bottleShadow.
    for (const state of bottle.children) removeParts(child(state, 'emptyShell'), ['face']);
  }

  // Official reward rendering uses stsRewardFace and the approved Continue
  // flag, while Skip uses its rounded face. None uses these old backings.
  for (const name of ['goldReward', 'stolenGold', 'claimPotion', 'cardReward',
    'relicReward1', 'relicReward2', 'emeraldKeyReward', 'continue']) {
    removePresetParts(child(battle, name) ?? child(potions, name), ['border', 'plate']);
  }
  removePresetParts(child(battle, 'skip'), ['border', 'plate', 'v25StateChrome']);
}

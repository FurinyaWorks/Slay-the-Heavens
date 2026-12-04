const parts=node=>node?.children??node?.controls??[];
const child=(node,name)=>parts(node).find(part=>part.name===name);

function passivePart(part){
  return ['container','image','text'].includes(part.kind)&&part.raycastTarget!==true&&part.focusable!==true&&parts(part).every(passivePart);
}

function removePassive(parent,names,alreadyHidden){
  for(const name of names){
    const part=child(parent,name);
    if(!part||!passivePart(part)||(alreadyHidden&&part.visible!==false))
      throw Error(`Obsolete HUD part can be used: ${parent.name}/${name}`);
  }
  parent.children=parts(parent).filter(part=>!names.includes(part.name));
}

export function trimDormantRunHud(stage){
  const oldDeck=['officialButtonBacking','ring','face','back2','back1','front','deckIcon'];
  const oldExit=['border','plate','menuStroke1','menuStroke2','menuStroke3'];
  for(const [entry,names] of [['deckEntry',oldDeck],['exitEntry',oldExit]]){
    const hit=child(child(child(stage,entry),'open'),'hit');
    for(const state of parts(hit)){
      // Foreground painting switches to this face before the run HUD is shown.
      // Existing captions and the physical preset remain available to writers.
      if(!child(state,'officialBattleHud'))throw Error(`Missing final HUD face: ${entry}/${state.name}`);
      removePassive(state,names,false);
    }
  }
  const bar=child(stage,'relicBar');
  removePassive(bar,['tray'],true);
  for(const slot of parts(bar).filter(part=>/^slot\d+$/.test(part.name)))
    removePassive(slot,['rim','face','more'],true);
}

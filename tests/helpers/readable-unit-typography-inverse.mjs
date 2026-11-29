// Test-only inverse of #439 plus reviewed #887/#897/#902 unit changes.
// Frozen actor/hero digests still compare every other field.
import assert from 'node:assert/strict';
function previousUnitInputs(unit,{hero}) {
 // #902 (732a1740): controller focus was removed; native pointer hits remain.
 const restoreFocus=(parent,name)=>{
  const matches=parent.children.filter(n=>n.name===name);assert.equal(matches.length,1,'unique reviewed hit '+name);
  const hit=matches[0];assert.equal(hit.kind,'cursorArea');assert.equal(Object.hasOwn(hit,'focusable'),false,'reviewed pointer-only hit '+name);
  parent.children[parent.children.indexOf(hit)]=Object.fromEntries(Object.entries(hit).flatMap(([key,value])=>
   key==='size'?[[key,value],['focusable',true]]:[[key,value]]));
 };
 restoreFocus(unit,'hit');
 if(hero){
  const rows=unit.children.filter(n=>n.name==='statusRow');assert.equal(rows.length,1);
  restoreFocus(rows[0],'hit');
  for(let i=1;i<=10;i++){
   restoreFocus(rows[0],'hit'+i);
   const counts=rows[0].children.filter(n=>n.name==='count'+i);assert.equal(counts.length,1);
   // #887 (c52f1a60): reserve a full native line's width for each stack count.
   assert.deepEqual(counts[0].size,[40,40],'reviewed stack count frame');counts[0].size[0]=64/3;
  }
 }else{
  // #897 (e2796fc9): exactly one dormant HP hit, plus the actor cursor boundary.
  assert.equal(unit.blockCursor,true,'reviewed actor cursor boundary');delete unit.blockCursor;
  const hits=unit.children.filter(n=>n.name==='hpHit');assert.equal(hits.length,1,'unique reviewed HP hit');
  assert.deepEqual(hits[0],{name:'hpHit',kind:'cursorArea',size:[320/3,12],visible:false},'reviewed HP hit fields');
  const index=unit.children.indexOf(hits[0]);
  assert.equal(unit.children[index+1]?.name,unit.children.some(n=>n.name==='intentVfxBehind')?'intentVfxBehind':'intentIcon','reviewed HP hit draw order');
  unit.children.splice(index,1);restoreFocus(unit,'intentHit');
 }
}
export function preReadableUnitTypography(unit,{hero=false}={}) {
 const previous=structuredClone(unit);
 const revert=(controls,name,before,after)=>{
  const matches=controls.filter(c=>c.name===name);assert.equal(matches.length,1,'unique reviewed text '+name);
  const text=matches[0].text;assert(text,'reviewed text '+name);
  assert.deepEqual([text.fontSize,text.minFontSize],[after,after],'exact readable typography '+name);
  text.fontSize=before;text.minFontSize=14;
 };
 for(const [name,before,after]of [['name',16,22],['hp',14,20],['damagePreview',16,22],['block',18,24],['floating',22,28]])
  revert(previous.children,name,before,after);
 if(hero){
  const rows=previous.children.filter(c=>c.name==='statusRow');assert.equal(rows.length,1);
  for(let i=1;i<=10;i++)revert(rows[0].children,'count'+i,14,20);
 }else{
  revert(previous.children,'intent',15,15);revert(previous.children,'intentLabel',16,22);
 }
 return previous;
}

export function preReviewedUnitSnapshot(unit,{hero=false}={}) {
 const previous=structuredClone(unit);previousUnitInputs(previous,{hero});
 return preReadableUnitTypography(previous,{hero});
}

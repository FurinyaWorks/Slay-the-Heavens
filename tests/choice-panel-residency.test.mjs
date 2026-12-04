import test from 'node:test';
import assert from 'node:assert/strict';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {prepareChoiceActionMaterials} from '../scripts/character-ui-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {applyOfficialAssets,officialAssetsTheme} from '../scripts/official-assets-layout.mjs';

const parts=node=>node.children??node.controls??[];
const child=(node,name)=>parts(node).find(part=>part.name===name);
const count=node=>1+parts(node).reduce((sum,part)=>sum+count(part),0);

function choice(qualityMaterials) {
 const game=gameLayout(),theme=officialAssetsTheme(nativeTheme);
 theme.qualityMaterials=qualityMaterials;
 applyOfficialAssets([game],theme);
 return child(game,'choicePanel');
}

test('native scroll choice drops unused pager trees in the production material profile',()=>{
 const ordinary=choice(false),production=choice(true);
 for(const name of ['before','after']){
  assert.equal(child(ordinary,name).visible,false);
  assert.equal(count(child(ordinary,name)),79);
  assert.equal(child(production,name),undefined);
 }
 assert.deepEqual(child(production,'cards'),child(ordinary,'cards'));
 for(const name of ['confirm','option1','option2']){
  const hit=child(child(production,name),'hit');
  assert.equal(hit.kind,'presetButton');
  assert.deepEqual(hit.states,child(child(ordinary,name),'hit').states);
 }
});

test('choice action artwork has native mounts below the original labels',()=>{
 const before=choice(true),panel=structuredClone(before),templates=[];
 prepareChoiceActionMaterials({children:[panel]},templates);
 assert.equal(count(before)-count(panel),168);
 assert.equal(templates.length,8);
 for(const name of ['confirm','option1','option2']){
  const previous=child(child(before,name),'hit'), next=child(child(panel,name),'hit');
  const role=name==='confirm'?'confirm':'potion';
  for(const state of parts(next)){
   const original=child(previous,state.name);
   const artwork=child(original,'roundedButton');
   const index=parts(original).indexOf(artwork);
   const template=templates.find(part=>part.name==='AbyssChoiceAction'+role+'_'+state.name);
   assert.deepEqual({...template,name:'roundedButton'},artwork);
   assert.equal(state.children[index].name,'roundedButtonMount');
   assert.equal(state.children[index+1].name,'label');
   assert.equal(state.children[index].visible,false);
   assert.deepEqual(state.children[index].children,[]);
  }
 }
});

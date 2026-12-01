import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {buildLuaData} from '../scripts/build-lua-data.mjs';
import {runLua} from '../scripts/test-lua.mjs';
import {historicalPresentationFixtures} from './helpers/historical-presentation-runner.mjs';

const entry='tests/lua/phase_four_presentation_render.lua';

test('each current prepared class really contains one Bell and one Necronomicurse, without changing its original regular pools',()=>{
 buildLuaData();writeFileSync('build/lua/current_bell_matrix.lua',`
local prepared=dofile('tests/lua/support/phase_four_presentation_data.lua')
for _,role in ipairs({'ironclad','silent','defect','watcher'})do
 local d=prepared(role);local bell,necro=0,0
 for _,card in ipairs(d.cards.cards)do if card.id=='curse_of_the_bell'then
  assert(card.sourceId=='CurseOfTheBell' and card.type=='curse' and card.cost==-2)
  assert(require('abyss_card_capability').isImplemented(card));bell=bell+1
 elseif card.id=='necronomicurse' then
  assert(card.sourceId=='Necronomicurse' and card.type=='curse' and card.cost==-2)
  assert(require('abyss_card_capability').isImplemented(card));necro=necro+1
 end end
 assert(necro==1,role..' must add exactly one Necronomicurse to the real complete matrix')
 assert(bell==1,role..' must add exactly one Bell to the real complete matrix')
end
print('CURRENT_BELL_MATRIX_FOUR_CLASSES_PASS')
`);
 const result=runLua('build/lua/current_bell_matrix.lua');assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/CURRENT_BELL_MATRIX_FOUR_CLASSES_PASS/);
});

for(const [i,role,variants]of [[1,'ironclad',164],[2,'silent',184],[3,'defect',184],[4,'watcher',204]]){
 test(`current ${role} real BattleUI and DeckUI retain every original card plus both Bell and Necronomicurse variants`,()=>{
  const file=i===1?entry:`tests/lua/phase_four_presentation_render_slice_${i}.lua`;
  assert.ok(!historicalPresentationFixtures.includes(file),'current matrix must never run against historical data');
  const result=runLua(file);assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,new RegExp(`phase_four_presentation_render: 1 passed; ${variants} real card render variants`));
 });
}

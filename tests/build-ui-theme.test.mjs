import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildUiTheme, colourToLua, validateTheme } from '../scripts/build-ui-theme.mjs';
import { luaString } from '../scripts/build-lua-data.mjs';
import { runLua } from '../scripts/test-lua.mjs';
import { loadContent } from '../scripts/validate-data.mjs';

const theme = () => JSON.parse(readFileSync('data/presentation/ui_theme.json', 'utf8'));
const content = loadContent('data');

function temporary(action) {
  const directory = mkdtempSync(join(tmpdir(), 'abyss-theme-'));
  try { return action(directory); } finally { rmSync(directory, { recursive: true, force: true }); }
}

test('colours convert to the 0-255 channels the client Color() expects', () => {
  assert.deepEqual(colourToLua('#D9BE8A'), { r: 217, g: 190, b: 138, a: 255 });
  assert.deepEqual(colourToLua('#0E1018CC'), { r: 14, g: 16, b: 24, a: 204 });
});

test('shipped theme passes validation and covers every enemy, status, potion, relic and node type', () => {
  assert.deepEqual(validateTheme(theme(), content), []);
});

test('source class-common relics retain localized identities and explicit temporary theme mappings', () => {
  const shipped = theme();
  for (const [id, sourceId, name, picture] of [
    ['snake_skull', 'Snake Skull', '异蛇头骨', 102031],
    ['data_disk', 'DataDisk', '数据磁盘', 102028],
    ['damaru', 'Damaru', '手摇鼓', 102028],
  ]) {
    const definition = content.relics.relics.find(relic => relic.id === id);
    assert.equal(definition?.sourceId, sourceId);
    assert.equal(definition?.name, name);
    assert.equal(shipped.icon.relic[id].id, picture);
    assert.equal(shipped.icon.relic[id].placeholder, true);
    assert.match(shipped.icon.relic[id].note, /专属美术与设备验收待完成/);
    const missing = structuredClone(shipped); delete missing.icon.relic[id];
    assert.ok(validateTheme(missing, content).includes(`icon.relic has no picture for ${id}`));
  }
});

test('actor action sounds cannot silently disappear from a player or enemy profile', () => {
  for (const key of ['player_action', ...content.enemies.enemies.map(enemy => `action_${enemy.id}`)]) {
    const broken = theme();
    delete broken.sound[key];
    assert.ok(validateTheme(broken, content).includes(`sound.${key} has no actor action sound`));
  }
});

test('validation rejects unreadable fonts, bad colours, unknown pictures and missing portraits', () => {
  const broken = theme();
  broken.font.card = 11;
  broken.color.gold = 'gold';
  broken.icon.hp = 999999;
  delete broken.icon.enemy.guardian;
  const errors = validateTheme(broken, content).join('\n');
  assert.match(errors, /font\.card is below/);
  assert.match(errors, /color\.gold is not/);
  assert.match(errors, /icon\.hp is not in the picture library/);
  assert.match(errors, /icon\.enemy has no picture for guardian/);
});

test('built theme loads in Lua with converted colours and without the design note', () => temporary(directory => {
  const output = join(directory, 'abyss_theme.lua');
  assert.equal(buildUiTheme(undefined, undefined, output), buildUiTheme(undefined, undefined, output));
  const script = join(directory, 'load.lua');
  writeFileSync(script, `package.path=${luaString(directory.replaceAll('\\', '/') + '/?.lua;')}..package.path\nlocal t=require('abyss_theme')\nassert(t.color.gold.r==227 and t.color.backdropVeil.a==204)\nassert(t.note==nil and t.layout.card.size[1]==148)\nassert(t.icon.gold.id==105077)\nprint('theme loaded')\n`);
  const result = runLua(script);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /theme loaded/);
}));

test('native card portrait source dimensions are validated without treating them as image IDs',()=>{
  const portrait=theme();
  portrait.icon.cardPortraits.strike={id:102035,status:'test-native-asset',size:[288,128]};
  assert.deepEqual(validateTheme(portrait,content),[]);
  for(const size of [[0,128],[-1,64],[144],[144,64,1],['144',64],[Infinity,64]]) {
    portrait.icon.cardPortraits.strike.size=size;
    assert(validateTheme(portrait,content).some(error=>error.includes('cardPortraits.strike.size')),JSON.stringify(size));
  }
});

test('candidate theme build rejects distinct formal statuses sharing one picture',()=>temporary(directory=>{
 for(const [status,other]of [['ritual','strength'],['buffer','artifact'],['panache','strength']]){
  const changed=theme();changed.icon.status[status]=changed.icon.status[other];
  const file=join(directory,'theme.json');writeFileSync(file,JSON.stringify(changed));
  assert.throws(()=>buildUiTheme(file,'data',join(directory,'rejected.lua')),/status.*shares.*picture/);
 }
}));

test('missing whole status icon table reports validation errors without throwing',()=>{
 const changed=theme();delete changed.icon.status;
 assert.match(validateTheme(changed,content).join('\n'),/icon.status has no picture for ritual/);
});

test('presentation asset registry SSOT validates verified sprites, 2D SFX, orb icons, and uiVfx contracts', () => temporary(directory => {
  const shipped = theme();
  assert.equal(shipped.icon.orb.lightning, 102001);
  assert.equal(shipped.icon.orb.frost, 102004);
  for (const [k, id] of [['flame', 110038], ['slashArc', 110029], ['slashClaw', 110030], ['slashCrescent', 106090], ['shatterBurst', 104004], ['shieldBreak', 110044], ['glowTight', 106055]]) {
    assert.equal(shipped.image[k], id);
    assert.equal(shipped.assetRegistry.images[k]?.id, id);
    assert.equal(shipped.assetRegistry.images[k]?.category, 'static_image');
  }
  for (const [k, id] of [['card_flip', 50898], ['card_shuffle', 50929], ['card_flutter', 30014], ['card_exhaust_burn', 50039], ['card_exhaust_ethereal', 50622], ['geo_slam', 40118], ['geo_thud', 50172], ['geo_rock_impact', 50470], ['block_break', 40201], ['block_shatter', 40199], ['orb_channel', 50519], ['orb_evoke_lightning', 40064], ['orb_evoke', 40391]]) {
    assert.equal(shipped.sound[k], id);
    assert.equal(shipped.assetRegistry.sounds[k]?.id, id);
    assert.equal(shipped.assetRegistry.sounds[k]?.category, 'audio_2d');
  }
  for (const [k, id, scope] of [['burn_plume', 10001113, 'ui'], ['exhaust_flare', 10001115, 'ui'], ['slash_steel', 10001144, 'ui'], ['slash_flame', 10001145, 'ui'], ['slash_electro', 10001146, 'ui'], ['geo_slam_ring', 10001122, 'ui'], ['shield_break_screen', 10002035, 'screen'], ['burn_vignette_screen', 10002022, 'screen']]) {
    assert.equal(shipped.uiVfx[k]?.id, id);
    assert.equal(shipped.uiVfx[k]?.scope, scope);
    assert.equal(shipped.uiVfx[k]?.status, 'native_unverified');
  }
  const broken = structuredClone(shipped);
  broken.uiVfx.burn_plume.id = 2; // 3D world EffectPlayer ID must be rejected
  broken.uiVfx.shield_break_screen.defaultLayer = 'AboveAllControls'; // fullscreen has no layer
  broken.assetRegistry.images.flame.id = 110039; // drift from theme.image.flame
  broken.sound.card_flip = 0;
  const errs = validateTheme(broken, content).join('\n');
  assert.match(errs, /uiVfx\.burn_plume id\/scope is outside Public\/UIVfx ranges/);
  assert.match(errs, /uiVfx\.shield_break_screen fullscreen control must not set defaultLayer/);
  assert.match(errs, /assetRegistry\.images\.flame\.id disagrees/);
  assert.match(errs, /sound\.card_flip must be a positive safe integer/);

  const output = join(directory, 'abyss_theme.lua');
  buildUiTheme(undefined, undefined, output);
  const script = join(directory, 'verify_registry.lua');
  writeFileSync(script, `package.path=${luaString(directory.replaceAll('\\', '/') + '/?.lua;')}..package.path\nlocal t=require('abyss_theme')\nassert(t.assetRegistry==nil)\nassert(t.image.flame==110038 and t.sound.block_break==40201)\nassert(t.icon.orb.lightning==102001 and t.icon.orb.frost==102004)\nassert(t.uiVfx.burn_plume.id==10001113 and t.uiVfx.burn_plume.defaultLayer=='AboveAllControls')\nassert(t.uiVfx.shield_break_screen.id==10002035 and t.uiVfx.shield_break_screen.defaultLayer==nil and t.uiVfx.shield_break_screen.playSoundEffect==false)\nprint('registry ok')\n`);
  const result = runLua(script);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /registry ok/);
}));

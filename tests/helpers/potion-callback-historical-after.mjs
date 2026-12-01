// The original extraction's complete after tree, not a projection of today's
// runtime. Keep later approved card/enemy names out of this historical oracle.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {potionCallbackBefore,potionCallbackSourceProof} from './epochs/potion/tests/helpers/potion-callback-source-inverse.mjs';
const hash=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const bytes=readFileSync(new URL('./potion-callback-after-11042528.json',import.meta.url));
assert.equal(hash(bytes),'a63dffee05302f550773f2cbe489445ed163a940eff41b8a51736d18af10b75c','exact Git checkpoint fixture');
const checkpoint=JSON.parse(bytes);
assert.equal(checkpoint.schemaVersion,1);
assert.equal(checkpoint.revision,'110425281a3d3baf3973c8abc7bf622052dfdd4c');
assert.equal(checkpoint.baseRevision,potionCallbackBefore.revision);
assert.equal(checkpoint.normalization,'LF');
assert.equal(checkpoint.luaTree,'eb4cad2846d472725853b33b103f571bc2d4e132');
assert.deepEqual(Object.keys(checkpoint.files),[
 'abyss_relic_hooks','abyss_relic_potion_hooks','abyss_run_card_catalog','abyss_run_potion_candidate',
],'all four actual Git deltas, including the contemporaneous catalog extraction');
for(const [name,file]of Object.entries(checkpoint.files)){
 assert.equal(file.path,`src/lua/${name}.lua`);
 assert.equal(file.source.replaceAll('\r\n','\n'),file.source);
 assert.equal(hash(file.source),file.sha256);assert.equal(blob(file.source),file.gitBlob);
 if(name!=='abyss_run_card_catalog')assert.equal(file.sha256,potionCallbackSourceProof.files[file.path].afterSha256);
 Object.freeze(file);
}
const files=Object.fromEntries(Object.entries({...potionCallbackBefore.files,...checkpoint.files}).sort(([a],[b])=>a<b?-1:a>b?1:0));
assert.equal(Object.keys(files).length,334,'complete original after corpus');
assert.deepEqual(Object.keys(files),Object.keys(checkpoint.inventory));
for(const [name,file]of Object.entries(files)){
 assert.deepEqual({sha256:hash(file.source),gitBlob:blob(file.source)},checkpoint.inventory[name],`complete Git owner ${name}`);
}
export const potionCallbackHistoricalAfter=Object.freeze({revision:checkpoint.revision,files:Object.freeze(files)});

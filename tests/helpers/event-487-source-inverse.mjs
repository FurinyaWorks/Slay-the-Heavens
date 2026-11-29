// Test-only exact inverse; production always uses the current source.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const bytes=readFileSync(new URL('../fixtures/event-487-source-inverse.json',import.meta.url),'utf8').replaceAll('\r\n','\n');
assert.equal(hash(bytes),'d26cd94526b156d432f7f3479356a0a4a7323f6ac8064170360e435d36da628c','complete event inverse proof identity');
const proof=JSON.parse(bytes);
// #1080 (92eff90c) adds previews to the exact prior Release owner (95b003d4).
// Unwind only those reviewed bytes before applying the immutable #487 inverse.
const matches=(text,sha256,gitBlob)=>hash(text)===sha256&&
 createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex')===gitBlob;
function beforeRelicPreview(source,text){
 if(text.includes('\r')||source!==text&&source!==text.replaceAll('\n','\r\n'))return source;
 if(!matches(text,'50634aeecabdab8ae5c384c0294cf727a2e9d20ce72ccee2b120856f4e2fdda3',
  '8881ccf2a077bfd4cb3cb4f911cc07ed82c15933'))return text;
 const preview=",previewRelicId=relic and 'nloths_gift'";
 assert.equal(text.split(preview).length,2,'exact N’loth preview change');
 const prior=text.replace(preview,'');
 assert(matches(prior,'89395ef63c0876b09097b051941e0560e5788ba9b8f863066e02ac146c790605',
  '0a145f7277b12dc7c9b068b4fd1126a78033708d'),'exact N’loth preview predecessor');
 return prior;
}
export function preEvent487Source(path,source){
 if(path!==proof.path||typeof source!=='string')return source;
 const text=beforeRelicPreview(source,source.replaceAll('\r\n','\n'));
 if(hash(text)!==proof.afterSha256)return source;
 const lines=text.split('\n');assert.equal(lines.length,proof.afterLines);
 for(const h of [...proof.hunks].reverse()){assert.deepEqual(lines.slice(h.at,h.at+h.after.length),h.after,'exact event inverse hunk');lines.splice(h.at,h.after.length,...h.before);}
 const prior=lines.join('\n');assert.equal(lines.length,proof.beforeLines);assert.equal(hash(prior),proof.beforeSha256,'complete historical event source identity');
 const forward=[...lines];for(const h of [...proof.hunks].reverse()){assert.deepEqual(forward.slice(h.beforeAt,h.beforeAt+h.before.length),h.before);forward.splice(h.beforeAt,h.before.length,...h.after);}
 assert.equal(forward.join('\n'),text,'exact event forward identity');return prior;
}

// Exact placement epoch only. No timing, budget, concurrency or runtime projection.
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const hash=value=>createHash('sha256').update(value).digest('hex');
const bytes=readFileSync(new URL('./posix15-shape-source-epoch.json.gz',import.meta.url));
assert.equal(hash(bytes),'9f75ddcfc0b6b5ef19c1750efab7d7a5360d9da4825a93de3c9cfe9e702e9b06');
export const posix15ShapeProof=Object.freeze(JSON.parse(gunzipSync(bytes)));
assert.equal(hash(posix15ShapeProof.beforeSource),posix15ShapeProof.beforeSha256);
assert.equal(hash(posix15ShapeProof.afterSource),posix15ShapeProof.afterSha256);
export function prePosix15ShapeSource(path,source){
 if(path!==posix15ShapeProof.path||typeof source!=='string'||hash(source.replaceAll('\r\n','\n'))!==posix15ShapeProof.afterSha256)return source;
 return posix15ShapeProof.beforeSource;
}

// The hosted matrix grew from 15 to 16 POSIX shards. Historical receipts
// retain their byte-exact test and matrix sources on this hotfix branch.
const posix16Sources = {
  "scripts/ci-quality-shape.mjs": {
    beforeSha256: "86b519a185be48c2b9417761b6a9f81ff7c30cd015c534e992f2f50da317ee78",
    afterSha256: "95cf9add27bab57bf69ee858850a14568c51b404b70c994cf137911b918a1b05",
    hunks: [
      {"at": 3, "before": "  posix:Object.freeze(Array.from({length:15},(_,i)=>i+1)),", "after": "  posix:Object.freeze(Array.from({length:16},(_,i)=>i+1)),"}
    ],
  },
  "tests/ci-complete-calibration.test.mjs": {
    beforeSha256: "dbad43af5352b91175c1c2cd7ef6c3a1c665523e516a416bb3f7d17377014269",
    afterSha256: "a29b64575f04cf0e21f8b927caabf34a38cb176aac9312a95b11e38a5857f762",
    hunks: [
      {"at": 21, "before": "import {prePosix15ShapeSource,posix15ShapeProof} from './helpers/posix15-shape-source-inverse.mjs';", "after": "import {prePosix15ShapeSource,posix15ShapeProof,prePosix16ReceiptSource} from './helpers/posix15-shape-source-inverse.mjs';"},
      {"at": 114, "before": "const path='scripts/ci-test-timings.json',binding=proof.files[path],before=JSON.parse(binding.beforeSource),after=JSON.parse(binding.afterSource),e=proof.evidence;", "after": "const full38Path='scripts/ci-quality-shape.mjs';\nconst full38Shape=prePosix16ReceiptSource(full38Path,rawBootstrapReadFileSync(full38Path,'utf8'));\nconst {qualityShardMatrices:full38Matrices,qualityShardJobs:full38ShardJobs}=await import('data:text/javascript,'+encodeURIComponent(full38Shape));\nconst full38Jobs=['check','presentation','engineering-posix',...full38ShardJobs,'impact','fast'];\nconst path='scripts/ci-test-timings.json',binding=proof.files[path],before=JSON.parse(binding.beforeSource),after=JSON.parse(binding.afterSource),e=proof.evidence;"},
      {"at": 423, "before": " assert.deepEqual(currentQualityShardMatrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(currentQualityShardJobs.length,33);assert.equal(currentFullQualityJobs.length,38);assert.equal(new Set(currentFullQualityJobs).size,38);", "after": " assert.deepEqual(full38Matrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(full38ShardJobs.length,33);assert.equal(full38Jobs.length,38);assert.equal(new Set(full38Jobs).size,38);"},
      {"at": 1674, "before": " assert.deepEqual(currentQualityShardMatrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(currentFullQualityJobs.length,38);", "after": " assert.deepEqual(full38Matrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(full38Jobs.length,38);"},
      {"at": 1844, "before": " assert.deepEqual(currentQualityShardMatrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(currentFullQualityJobs.length,38);", "after": " assert.deepEqual(full38Matrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n assert.equal(full38Jobs.length,38);"},
      {"at": 1987, "before": " for(const [platform,count,budget]of [['win32',18,1800000],['linux',15,1200000]]){", "after": " const platforms=[['win32',currentQualityShardMatrices.windows.length,1800000],['linux',currentQualityShardMatrices.posix.length,1200000]];\n for(const [platform,count,budget]of platforms){"},
      {"at": 2024, "before": " assert.deepEqual(currentQualityShardMatrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:15},(_,i)=>i+1)});\n for(const [platform,count,target,guard]of [['win32',18,1800000,2700000],['linux',15,1200000,1800000]]){", "after": " assert.deepEqual(currentQualityShardMatrices,{windows:Array.from({length:18},(_,i)=>i+1),posix:Array.from({length:16},(_,i)=>i+1)});\n assert.equal(currentQualityShardJobs.length,34);\n assert.equal(currentFullQualityJobs.length,39);\n assert.equal(new Set(currentFullQualityJobs).size,39);\n for(const [platform,count,target,guard]of [['win32',18,1800000,2700000],['linux',16,1200000,1800000]]){"}
    ],
  },
  "tests/ci-impact.test.mjs": {
    beforeSha256: "0095b9acc0c9c377704b05f3029e74302474256f8a434417dd5c0678b96caa1d",
    afterSha256: "b5e948b9b45e504b25aee9b9fa4754524136c7b9573bf176be1faa05c270a131",
    hunks: [
      {"at": 248, "before": " const root=mkdtempSync(join(tmpdir(),'impact-posix15-')),cli=resolve('scripts/ci-impact.mjs');", "after": " const root=mkdtempSync(join(tmpdir(),'impact-posix16-')),cli=resolve('scripts/ci-impact.mjs');"},
      {"at": 274, "before": "   assert.equal(JSON.parse(emitted.windows_shards).length,18);assert.equal(JSON.parse(emitted.posix_shards).length,15);", "after": "   assert.equal(JSON.parse(emitted.windows_shards).length,18);assert.equal(JSON.parse(emitted.posix_shards).length,16);"}
    ],
  },
  "tests/ci-posix-shards.test.mjs": {
    beforeSha256: "7075d2a2a905d06667cc593c8a4413499700774d4b6403033d6658245bc990c9",
    afterSha256: "90ea5413b1b25a14687dfe348096f8e8d135a52e249a45504d2e6f6f8aad449f",
    hunks: [
      {"at": 0, "before": "import { originalWorkflow } from './helpers/ci-runtime-workflow.mjs';", "after": "import {prePosix16ReceiptSource} from './helpers/posix15-shape-source-inverse.mjs';\nimport { originalWorkflow } from './helpers/ci-runtime-workflow.mjs';"},
      {"at": 73, "before": "test('current POSIX matrix consumes fifteen shared shards with serial full regression and the authorized execution guard',()=>{\n  assert.deepEqual(qualityShardMatrices.posix,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]);", "after": "test('current POSIX matrix consumes sixteen shared shards with serial full regression and the authorized execution guard',()=>{\n  assert.deepEqual(qualityShardMatrices.posix,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);"},
      {"at": 91, "before": "});", "after": "});\n\ntest('historical matrix receipts bind the exact prior 15-shard source and reject file or byte drift', () => {\n  const path = 'scripts/ci-quality-shape.mjs';\n  const current = readFileSync(path, 'utf8').replaceAll('\\r\\n', '\\n');\n  const prior = prePosix16ReceiptSource(path, current);\n  assert.equal(createHash('sha256').update(prior).digest('hex'),\n    '86b519a185be48c2b9417761b6a9f81ff7c30cd015c534e992f2f50da317ee78');\n  assert.equal(prePosix16ReceiptSource(path, current.replaceAll('\\n', '\\r\\n')), prior.replaceAll('\\n', '\\r\\n'));\n  for (const altered of [prior, current + '\\n', current.slice(1), current.replace('length:16', 'length:14')]) {\n    assert.equal(prePosix16ReceiptSource(path, altered), altered);\n  }\n  assert.equal(prePosix16ReceiptSource('scripts/foreign.mjs', current), current);\n});"}
    ],
  },
  "tests/delivery.test.mjs": {
    beforeSha256: "8450cf025ac639efea3d40452f614fa5200ab5b21b2ca59e82ad7b0b87b1318d",
    afterSha256: "7dd7db0277894219ed3246fa9b8af90234e1e5b5bfad5ac9a10ddd54eaa70bec",
    hunks: [
      {"at": 550, "before": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15]].map(([windows,posix])=>e=>{", "after": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15],[18,15]].map(([windows,posix])=>e=>{"},
      {"at": 556, "before": "  e=>e.jobs=e.jobs.filter(j=>j.name!=='engineering-posix (15/15)'),\n  e=>e.jobs.push({...e.jobs.find(j=>j.name==='engineering-posix (15/15)'),id:3000}),\n  e=>e.jobs.find(j=>j.name==='engineering-posix (15/15)').name='engineering-posix (15/14)',", "after": "  e=>e.jobs=e.jobs.filter(j=>j.name!=='engineering-posix (16/16)'),\n  e=>e.jobs.push({...e.jobs.find(j=>j.name==='engineering-posix (16/16)'),id:3000}),\n  e=>e.jobs.find(j=>j.name==='engineering-posix (16/16)').name='engineering-posix (16/15)',"},
      {"at": 712, "before": "    assert.deepEqual(qualityShardMatrices.posix,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]);\n    assert.equal(qualityShardJobs.length,33,'current hosted shape is 18 Windows plus 15 POSIX shards');", "after": "    assert.deepEqual(qualityShardMatrices.posix,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);\n    assert.equal(qualityShardJobs.length,34,'current hosted shape is 18 Windows plus 16 POSIX shards');"},
      {"at": 721, "before": "      Array.from({length:15},(_,i)=>`engineering-posix (${i+1}/15)`));", "after": "      Array.from({length:16},(_,i)=>`engineering-posix (${i+1}/16)`));"},
      {"at": 731, "before": "    const example=proof.jobs.find(job=>job.name==='engineering-posix (1/15)');", "after": "    const example=proof.jobs.find(job=>job.name==='engineering-posix (1/16)');"},
      {"at": 740, "before": "test('old fully green twenty-one-, twenty-five-, twenty-seven-, twenty-eight-, thirty-, thirty-three-, thirty-five-, thirty-six- and thirty-seven-job shapes cannot certify current delivery or supply its first-shard receipt',()=>{\n  for(const [windows,posix] of [[8,8],[11,9],[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15]])for(const layer of ['preflight','push']){", "after": "test('old fully green twenty-one-, twenty-five-, twenty-seven-, twenty-eight-, thirty-, thirty-three-, thirty-five-, thirty-six-, thirty-seven- and thirty-eight-job shapes cannot certify current delivery or supply its first-shard receipt',()=>{\n  for(const [windows,posix] of [[8,8],[11,9],[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15],[18,15]])for(const layer of ['preflight','push']){"},
      {"at": 757, "before": "test('current PR and push delivery reject a missing eighteenth Windows or fifteenth POSIX shard, duplicates and forged job totals or source identity',()=>{", "after": "test('current PR and push delivery reject a missing eighteenth Windows or sixteenth POSIX shard, duplicates and forged job totals or source identity',()=>{"}
    ],
  },
  "tests/full-quality.test.mjs": {
    beforeSha256: "e48b9fb016894e281568bb54d7fff3f5d8e3aaf231c94ce985b209844f10b159",
    afterSha256: "2a4143307136df4804a35fc50f292979d0240eec01585d04e875fe0f3e5630db",
    hunks: [
      {"at": 33, "before": "test('Full publisher cannot certify old 27/28/30/33/35/36/37-job shapes or a forged/missing current actual shard',()=>{", "after": "test('Full publisher cannot certify old 27/28/30/33/35/36/37/38-job shapes or a forged/missing current actual shard',()=>{"},
      {"at": 35, "before": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15]].map(([windows,posix])=>e=>{", "after": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15],[18,15]].map(([windows,posix])=>e=>{"},
      {"at": 41, "before": "  e=>e.jobs=e.jobs.filter(j=>j.name!=='engineering-posix (15/15)'),\n  e=>e.jobs.push({...e.jobs.find(j=>j.name==='engineering-posix (15/15)'),id:3000}),\n  e=>e.jobs.find(j=>j.name==='engineering-posix (15/15)').name='engineering-posix (15/14)',", "after": "  e=>e.jobs=e.jobs.filter(j=>j.name!=='engineering-posix (16/16)'),\n  e=>e.jobs.push({...e.jobs.find(j=>j.name==='engineering-posix (16/16)'),id:3000}),\n  e=>e.jobs.find(j=>j.name==='engineering-posix (16/16)').name='engineering-posix (16/15)',"},
      {"at": 51, "before": "  e=>{e.jobs=e.jobs.filter(job=>job.name!=='rules (18/18)');e.jobTotal=37;e.matrix={windows:17,posix:15};},", "after": "  e=>{e.jobs=e.jobs.filter(job=>job.name!=='rules (18/18)');e.jobTotal=38;e.matrix={windows:17,posix:16};},"},
      {"at": 54, "before": "  const e=fixture();assert.equal(e.jobs.length,38);mutate(e);", "after": "  const e=fixture();assert.equal(e.jobs.length,39);mutate(e);"},
      {"at": 263, "before": "test('all thirty-three actual shard identities are mandatory for current Full admission',()=>{\n assert.equal(qualityShardJobs.length,33);", "after": "test('all thirty-four actual shard identities are mandatory for current Full admission',()=>{\n assert.equal(qualityShardJobs.length,34);"}
    ],
  },
  "tests/helpers/ci-complete-calibration-source-inverse.mjs": {
    beforeSha256: "02ba9ca1d056022b3013127a3820f2225d840c8ec898243297c0e3769416a871",
    afterSha256: "671d82d54a6beb4721b889679c7acf6f886557fac3c974fc8511337dc63fdf2b",
    hunks: [
      {"at": 8, "before": "import {prePosix15ShapeSource} from './posix15-shape-source-inverse.mjs';", "after": "import {prePosix15ShapeSource,prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';"},
      {"at": 51, "before": " source=prePosix15ShapeSource(path,source);", "after": " if(path==='scripts/ci-quality-shape.mjs')source=prePosix16ReceiptSource(path,source);\n source=prePosix15ShapeSource(path,source);"}
    ],
  },
  "tests/helpers/reward-query-planning-contract.mjs": {
    beforeSha256: "34d12e5b885eda7d1c94dbb9a491f4d83308f81558c56780dc27094342fb9c9e",
    afterSha256: "3cfb060cbac9a7bb2affd70fffcdaa9f60bbe00ce2e035be7edcd45a86ec00c4",
    hunks: [
      {"at": 0, "before": "import {prePosix15ShapeSource} from './posix15-shape-source-inverse.mjs';", "after": "import {prePosix15ShapeSource,prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';"},
      {"at": 43, "before": "  const shape=prePosix14ShapeSource('scripts/ci-quality-shape.mjs',prePosix15ShapeSource('scripts/ci-quality-shape.mjs',preComponentUiCiSource('scripts/ci-quality-shape.mjs',liveContext.read('scripts/ci-quality-shape.mjs'))));", "after": "  const shapePath='scripts/ci-quality-shape.mjs';\n  const prior=prePosix16ReceiptSource(shapePath,liveContext.read(shapePath));\n  const shape=prePosix14ShapeSource(shapePath,prePosix15ShapeSource(shapePath,preComponentUiCiSource(shapePath,prior)));"}
    ],
  },
  "tests/merge-queue.test.mjs": {
    beforeSha256: "083d1b134bcf73abbbd5fdbe1783358992fb99fdb5b7d87d1a33e94d22b6ccbd",
    afterSha256: "22aa26ad676e3a3c7caac23381544f7023a8bc078c1e938add4f385df68d67ff",
    hunks: [
      {"at": 90, "before": "test('native queue rejects old 13/9, 14/9, 16/9, 16/12, 17/13, 17/14 or 17/15 green jobs, missing rules18 or POSIX15, duplicates and forged totals or source receipts',()=>{", "after": "test('native queue rejects old 13/9, 14/9, 16/9, 16/12, 17/13, 17/14, 17/15 or 18/15 green jobs, missing rules18 or POSIX16, duplicates and forged totals or source receipts',()=>{"},
      {"at": 94, "before": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15]].map(([windows,posix])=>e=>{", "after": "  ...[[13,9],[14,9],[16,9],[16,12],[17,13],[17,14],[17,15],[18,15]].map(([windows,posix])=>e=>{"},
      {"at": 311, "before": "test('all thirty-three actual shard identities are mandatory for current native queue admission',()=>{", "after": "test('all thirty-four actual shard identities are mandatory for current native queue admission',()=>{"},
      {"at": 313, "before": " assert.equal(qualityShardMatrices.posix.length,15);\n assert.equal(qualityShardJobs.length,33);", "after": " assert.equal(qualityShardMatrices.posix.length,16);\n assert.equal(qualityShardJobs.length,34);"}
    ],
  }
};

export function prePosix16ReceiptSource(path,source) {
  if (!Object.hasOwn(posix16Sources,path) || typeof source !== 'string') return source;
  const record = posix16Sources[path];
  const lf = source.replaceAll('\r\n','\n');
  if (hash(lf) !== record.afterSha256 || (source !== lf && source !== lf.replaceAll('\n','\r\n'))) return source;
  const prior = restoreExactFixtureHunks({path,...record},path,lf);
  return source === lf ? prior : prior.replaceAll('\n','\r\n');
}

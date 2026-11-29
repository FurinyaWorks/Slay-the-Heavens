// Historical v2.0.0 sourceSuccessors only. Raw Hotfix build/package inputs stay live.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// Reverse reviewed Git commits: #906; 2894dfea (2.1.1); 37f71813 (2.1.2);
// and the actual 84bcea1b/b6ba4614/fe60c811/ae19c8df changelog changes.
// All four chains terminate together on exact c52f1a603 (v2.0.0).
const owners = {
 "package.json": [
  {
   "path": "package.json",
   "beforeSha256": "057adad89cfe44ad4d52f8cd538afca6ea73a398cf0ec576bf2f187eaa36aa01",
   "beforeBlob": "3e6d39af223dfae242f108440dc23e0c675569cb",
   "afterSha256": "b398dd1b001834f95188e172f8c960118f011010781323cb13b3478d7156a70a",
   "afterBlob": "59875c50c76c2c33d361811a9708df8dd905286c",
   "hunks": [
    {
     "at": 1,
     "before": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.1\",\n  \"private\": true,",
     "after": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.2\",\n  \"private\": true,"
    }
   ]
  },
  {
   "path": "package.json",
   "beforeSha256": "ba29a08fc203195bba8c9acd047274167f2de046f8a29e54a681f72faa314e77",
   "beforeBlob": "8b3f35c25c42aa7276a5ab334ae7112fe9dbe01b",
   "afterSha256": "057adad89cfe44ad4d52f8cd538afca6ea73a398cf0ec576bf2f187eaa36aa01",
   "afterBlob": "3e6d39af223dfae242f108440dc23e0c675569cb",
   "hunks": [
    {
     "at": 1,
     "before": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.0.0\",\n  \"private\": true,",
     "after": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.1\",\n  \"private\": true,"
    }
   ]
  },
  {
   "path": "package.json",
   "beforeSha256": "f1b1fa527b0a019901c4aa48789a52df9efd31e00f7b4c0ca19057efc2fae15a",
   "beforeBlob": "e806f335584a5ea916e4e035626044480bff7357",
   "afterSha256": "ba29a08fc203195bba8c9acd047274167f2de046f8a29e54a681f72faa314e77",
   "afterBlob": "8b3f35c25c42aa7276a5ab334ae7112fe9dbe01b",
   "hunks": [
    {
     "at": 24,
     "before": "    \"verify:ui\": \"node scripts/verify-ui-acceptance.mjs docs/design/ui-acceptance.json\",\n    \"check:syntax\": \"node scripts/check-syntax.mjs\",\n    \"validate:data\": \"node scripts/validate-data.mjs\",",
     "after": "    \"verify:ui\": \"node scripts/verify-ui-acceptance.mjs docs/design/ui-acceptance.json\",\n    \"check:syntax\": \"node scripts/check-syntax.mjs && npm run check:release-text\",\n    \"check:release-text\": \"node scripts/check-release-text.mjs\",\n    \"validate:data\": \"node scripts/validate-data.mjs\","
    },
    {
     "at": 41,
     "before": "    \"test:related\": \"node scripts/test-affected.mjs\",\n    \"check:platform-load\": \"npm run build:data && npm run build:ui && node scripts/platform-load.mjs daily\",\n    \"verify:platform-load\": \"node scripts/platform-load.mjs release\",",
     "after": "    \"test:related\": \"node scripts/test-affected.mjs\",\n    \"check:platform-load\": \"npm run build:data && npm run build:ui && npm run check:release-text -- --generated=build/lua && node scripts/platform-load.mjs daily\",\n    \"verify:platform-load\": \"node scripts/platform-load.mjs release\","
    }
   ]
  }
 ],
 "package-lock.json": [
  {
   "path": "package-lock.json",
   "beforeSha256": "b5a3c0c22a4ddfe66bfb3e79a33cd35074ca73781f620cd88af335fe30b2f6ec",
   "beforeBlob": "0a9d6e19e5fd4bd94b17ed8f8998e3cf5cc060c6",
   "afterSha256": "f91cb0e36e6f62e87bb191222d07ca17c8b351023c77b058942d61d05943d7ac",
   "afterBlob": "77f1e424e13e2de1169a699b8d2c96528fa9884d",
   "hunks": [
    {
     "at": 1,
     "before": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.1\",\n  \"lockfileVersion\": 3,",
     "after": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.2\",\n  \"lockfileVersion\": 3,"
    },
    {
     "at": 7,
     "before": "      \"name\": \"slay-the-abyss\",\n      \"version\": \"2.1.1\",\n      \"license\": \"SEE LICENSE IN LICENSE\",",
     "after": "      \"name\": \"slay-the-abyss\",\n      \"version\": \"2.1.2\",\n      \"license\": \"SEE LICENSE IN LICENSE\","
    }
   ]
  },
  {
   "path": "package-lock.json",
   "beforeSha256": "4324b6b6d38e7c8dc3d8d00a374663cf4eaf27e02f72ca4eebd51a63414c2436",
   "beforeBlob": "7d16dba5458e565e4aeb82036011622c5689bee5",
   "afterSha256": "b5a3c0c22a4ddfe66bfb3e79a33cd35074ca73781f620cd88af335fe30b2f6ec",
   "afterBlob": "0a9d6e19e5fd4bd94b17ed8f8998e3cf5cc060c6",
   "hunks": [
    {
     "at": 1,
     "before": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.0.0\",\n  \"lockfileVersion\": 3,",
     "after": "  \"name\": \"slay-the-abyss\",\n  \"version\": \"2.1.1\",\n  \"lockfileVersion\": 3,"
    },
    {
     "at": 7,
     "before": "      \"name\": \"slay-the-abyss\",\n      \"version\": \"2.0.0\",\n      \"license\": \"SEE LICENSE IN LICENSE\",",
     "after": "      \"name\": \"slay-the-abyss\",\n      \"version\": \"2.1.1\",\n      \"license\": \"SEE LICENSE IN LICENSE\","
    }
   ]
  }
 ],
 ".release-please-manifest.json": [
  {
   "path": ".release-please-manifest.json",
   "beforeSha256": "67e95d962da4978f64c3f9656a9602f85d2ed7ae097e92ab16e9124fa83991a2",
   "beforeBlob": "48fbed9138c465728757742777f05de0f5d5a2a2",
   "afterSha256": "c630fa6f454b840a3bb944858af201e6c1cc0948e36a46fa2a9f5c5e178dae86",
   "afterBlob": "25d36ffaa42425e4dbeac0caa183c017bf409f05",
   "hunks": [
    {
     "at": 0,
     "before": "{\n  \".\": \"2.1.1\"\n}",
     "after": "{\n  \".\": \"2.1.2\"\n}"
    }
   ]
  },
  {
   "path": ".release-please-manifest.json",
   "beforeSha256": "9e38a481f52b5af8537babca8f5d13d5a0ab72473e1deba2e1aeb71e05dcd5b9",
   "beforeBlob": "895bf0e35e87e52e09aff04e9d35f554e99ae4b4",
   "afterSha256": "67e95d962da4978f64c3f9656a9602f85d2ed7ae097e92ab16e9124fa83991a2",
   "afterBlob": "48fbed9138c465728757742777f05de0f5d5a2a2",
   "hunks": [
    {
     "at": 0,
     "before": "{\n  \".\": \"2.0.0\"\n}",
     "after": "{\n  \".\": \"2.1.1\"\n}"
    }
   ]
  }
 ],
 "CHANGELOG.md": [
  {
   "path": "CHANGELOG.md",
   "beforeSha256": "566bc5cb48aa8e190e9199082f2c206655bb1ee250f8b250ea8959fc3cf4c255",
   "beforeBlob": "211b566df79f0795d4018cc51a4627f73d6528fd",
   "afterSha256": "b15bf7e79642320f4ca5139c7a98c4b6821e2839d6859afdaad7d6fa8e6f0098",
   "afterBlob": "f8b6f3d773bfadb986ac7d76e394e24df07777a8",
   "hunks": [
    {
     "at": 6,
     "before": "`v1.0.0` 为正式参赛作品的待验收候选，与旧 Alpha 作品独立。2026-10-29用户确认旅行者已通关两幕并授权发布：本版只开放岩系旅行者，雷电将军移至下一版本。实际平台发布凭证尚未登记，以下版本日期不代表已经公开上线。\n",
     "after": "`v1.0.0` 为正式参赛作品的待验收候选，与旧 Alpha 作品独立。2026-10-29用户确认旅行者已通关两幕并授权发布：本版只开放岩系旅行者，雷电将军移至下一版本。实际平台发布凭证尚未登记，以下版本日期不代表已经公开上线。\n\n## v2.1.2 (2026-11-28)\n\n### 优化\n\n* 减少战斗画面的重复刷新。\n* 减少卡组页面的重复绘制和卡牌信息计算。\n* 选角立绘加载时显示提示，加载完成后一次显示完整立绘。\n\n### 修复\n\n* 切换手牌时，清除上一张牌残留的焦点状态。\n"
    }
   ]
  },
  {
   "path": "CHANGELOG.md",
   "beforeSha256": "7f494da95d60e23f50495408729fcc50f019eef8728ecc68641493d45c390cbc",
   "beforeBlob": "a605e8a3d84043665b84a248863817bdfce77514",
   "afterSha256": "566bc5cb48aa8e190e9199082f2c206655bb1ee250f8b250ea8959fc3cf4c255",
   "afterBlob": "211b566df79f0795d4018cc51a4627f73d6528fd",
   "hunks": [
    {
     "at": 14,
     "before": "* 减少战斗中重复更新敌人名称的开销。\n",
     "after": "* 减少战斗中重复更新敌人名称的开销。\n* 减少官方卡组打开和翻页时重复更新控件的开销。\n"
    }
   ]
  },
  {
   "path": "CHANGELOG.md",
   "beforeSha256": "99b0600e8aa2fffd393e0d19877264f9a7f05c23d767b1513ac143a706c866fd",
   "beforeBlob": "8b9340ea16e773bcabff0a97f98d5faa2c21ecaa",
   "afterSha256": "7f494da95d60e23f50495408729fcc50f019eef8728ecc68641493d45c390cbc",
   "afterBlob": "a605e8a3d84043665b84a248863817bdfce77514",
   "hunks": [
    {
     "at": 11,
     "before": "\n* 减少战斗中重复更新敌人名称的开销。",
     "after": "\n* 怪物精绘数据在首次使用时解码，减少标题初始化时的计算。\n* 减少启动时绑定地图控件的重复查找。\n* 减少战斗中重复更新敌人名称的开销。"
    }
   ]
  },
  {
   "path": "CHANGELOG.md",
   "beforeSha256": "3cf8a704709e443af242c8cda0a7070b9317f4598e9eee2a95ff0c91e1737ec0",
   "beforeBlob": "8ce70e134ba88584ec9f19e69a55cc1334dc9ce0",
   "afterSha256": "99b0600e8aa2fffd393e0d19877264f9a7f05c23d767b1513ac143a706c866fd",
   "afterBlob": "8b9340ea16e773bcabff0a97f98d5faa2c21ecaa",
   "hunks": [
    {
     "at": 11,
     "before": "\n* 优化战斗中的手牌与敌人界面，减少每帧重复更新。\n",
     "after": "\n* 减少战斗中重复更新敌人名称的开销。\n"
    }
   ]
  },
  {
   "path": "CHANGELOG.md",
   "beforeSha256": "50a35daf679051577ce4cc49709a6914ecd01378294ef76b06057541046808f8",
   "beforeBlob": "54e7e117d33a7143abf182982acdf866392a9250",
   "afterSha256": "3cf8a704709e443af242c8cda0a7070b9317f4598e9eee2a95ff0c91e1737ec0",
   "afterBlob": "8ce70e134ba88584ec9f19e69a55cc1334dc9ce0",
   "hunks": [
    {
     "at": 6,
     "before": "`v1.0.0` 为正式参赛作品的待验收候选，与旧 Alpha 作品独立。2026-10-29用户确认旅行者已通关两幕并授权发布：本版只开放岩系旅行者，雷电将军移至下一版本。实际平台发布凭证尚未登记，以下版本日期不代表已经公开上线。\n",
     "after": "`v1.0.0` 为正式参赛作品的待验收候选，与旧 Alpha 作品独立。2026-10-29用户确认旅行者已通关两幕并授权发布：本版只开放岩系旅行者，雷电将军移至下一版本。实际平台发布凭证尚未登记，以下版本日期不代表已经公开上线。\n\n## v2.1.1 (2026-11-25)\n\n### 优化\n\n* 优化战斗中的手牌与敌人界面，减少每帧重复更新。\n"
    }
   ]
  }
 ]
};

// Read the next older preflight layer using exactly its independently reviewed bytes.
const preflight = {
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "893774507bbc1f98d6e41f9ed9271dcfb5b5ebf147bfd4de5619775148bcfc33",
 "beforeBlob": "cdbc023526b99ad4171862675ad991e7967f67c8",
 "afterSha256": "3cb49bb7b141a7c1bd2fe5e654945e275a9024b7d6640e8949a20f6db02237d9",
 "afterBlob": "c7908ba560d7de127a674af8319d7c0a5be18470",
 "hunks": [
  {
   "at": 0,
   "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixRefinedPreflightSource,hotfixRefinedPriorRead} from './hotfix-v212-refined-release-source.mjs';",
   "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixMetadataPreflightSource,hotfixMetadataPriorRead} from './hotfix-v212-metadata-source.mjs';\nimport {beforeHotfixRefinedPreflightSource,hotfixRefinedPriorRead} from './hotfix-v212-refined-release-source.mjs';"
  },
  {
   "at": 313,
   "before": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,source))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);",
   "after": "function beforeReleaseUiBuildSource(path,source,hotfixLegalRead){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,source)))));\n source=hotfixLegalEvidenceSource(path,source,hotfixLegalRead);"
  },
  {
   "at": 537,
   "before": " }\n for(const [path,sha] of Object.entries(sourceSuccessors)){\n  const source=beforeV2UiAdmission(path,beforeCoopCiSource(path,read(path,'utf8')));\n  assert(typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))===sha,'fresh complete integration source: '+path);",
   "after": " }\n // Only the already authenticated Hotfix cohort uses this read view.\n const metadataRead=hotfixLegalRead?hotfixMetadataPriorRead(read,hotfixLegalRead):read;\n for(const [path,sha] of Object.entries(sourceSuccessors)){\n  const source=beforeV2UiAdmission(path,beforeCoopCiSource(path,metadataRead(path,'utf8')));\n  assert(typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))===sha,'fresh complete integration source: '+path);"
  },
  {
   "at": 546,
   "before": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,source))));\n source=beforeCharacterSelectionSource(path,source);",
   "after": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,beforeHotfixRefinedPreflightSource(path,beforeHotfixLegalPreflightSource(path,beforeHotfixMetadataPreflightSource(path,source)))));\n source=beforeCharacterSelectionSource(path,source);"
  }
 ]
};

const uniform=source=>{
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
};
const sha=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const exact=(lf,sha256,gitBlob)=>lf!==null&&sha(lf)===sha256&&blob(lf)===gitBlob;
const current=(path,source)=>exact(uniform(source),owners[path][0].afterSha256,owners[path][0].afterBlob);
function project(path,source,chain){
 const lf=uniform(source);
 if(!exact(lf,chain[0].afterSha256,chain[0].afterBlob))return source;
 let prior=lf;
 for(const step of chain){
  assert(exact(prior,step.afterSha256,step.afterBlob),'complete Hotfix metadata successor: '+path);
  prior=restoreExactFixtureHunks(step,path,prior);
  assert(exact(prior,step.beforeSha256,step.beforeBlob),'complete Hotfix metadata predecessor: '+path);
 }
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}
export function hotfixMetadataPriorRead(read,readRaw){
 const seen=Object.keys(owners).map(path=>[path,readRaw(path,'utf8')]);
 for(const [path,source] of seen)assert(current(path,source),'fresh Hotfix metadata source: '+path);
 return (path,encoding)=>{
  if(encoding!=='utf8'||!Object.hasOwn(owners,path))return read(path,encoding);
  const source=readRaw(path,encoding);
  assert(current(path,source),'fresh Hotfix metadata source: '+path);
  return project(path,source,owners[path]);
 };
}
export function beforeHotfixMetadataPreflightSource(path,source){
 return path===preflight.path?project(path,source,[preflight]):source;
}

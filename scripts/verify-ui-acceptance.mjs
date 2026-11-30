import {artBuildOptionsFromReceipt} from './art-features.mjs';
import { readFileSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import Ajv from 'ajv';
import { resolve, dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { fileRecord, validDate, sha256 } from './evidence-files.mjs';
import { inside } from './evidence-files.mjs';
import { requireStartupEvidence } from './native-playtest-evidence.mjs';
import { sourceInputs, payloadDigest } from './build-native-candidate.mjs';
import { verifiedPayloadInputs } from './hosted-gil-receipt.mjs';
import { verifyNativeCardArtReceipt } from './card-art-samples.mjs';
import { indexPath } from './render-ui-reference-table.mjs';
import { loadUiReferences } from './check-ui-references.mjs';

const schema = JSON.parse(readFileSync(new URL('../schemas/ui-acceptance.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv({strict: true, allErrors: true}).compile(schema);
const relativeImagePath = new RegExp(schema.definitions.relativeImagePath.pattern);
function decodeImage(file) {
  const result=spawnSync(process.env.ABYSS_PYTHON||'python',['-c','from PIL import Image; import sys; im=Image.open(sys.argv[1]); im.verify(); im=Image.open(sys.argv[1]); im.load(); assert im.width>0 and im.height>0',file],{encoding:'utf8',timeout:10000});
  if(result.error || result.status!==0)throw new Error(`Image decode failed: ${result.error?.message||result.stderr}`);
}
const legacyVersion = 'v2.0.0';
const inheritsV2Design = new Set(['v2.1.0', 'v2.1.1', 'v2.1.2', 'v2.2.0']);
const scope = row => `${row.codePath} ${row.state}`;

function versionedApprovals(references, targetVersion) {
  const current = references.filter(row => row.targetVersion === targetVersion);
  // These engineering releases retain the earlier approved screens unless their own index replaces the scope.
  const inherited = inheritsV2Design.has(targetVersion) ? references.filter(row => row.targetVersion === legacyVersion) : [];
  const currentScopes = new Set(current.map(scope));
  const approvals = [...current, ...inherited.filter(row => !currentScopes.has(scope(row)))]
    .filter(row => row.status === 'APPROVED');
  return {current, inherited, approvals};
}

export function approvedDesignDigest(root=resolve('docs/design'), references=loadUiReferences(resolve(root,'../..')),
  targetVersion=legacyVersion) {
  const {approvals} = versionedApprovals(references, targetVersion);
  if (!approvals.length) throw new Error(`No approved UI design for ${targetVersion}`);
  return sha256(JSON.stringify(approvals.map(({codePath,state,revision,reference,acceptanceScreen,acceptanceImage,note}) =>
    JSON.stringify({codePath,state,revision,reference,acceptanceScreen,acceptanceImage,note})).sort()));
}

// Required information and actions for the approved v2.0.0 screens.
export const criticalUiChecks = {
  menu: ['title', 'start', 'quit'],
  character: ['selection', 'initialStats', 'initialDeck', 'confirm', 'back'],
  potions: ['effect', 'target', 'cancelWithoutConsumption', 'discard'],
  exit: ['discoverable', 'blocksUnderlyingInput', 'cancelPreservesRun', 'platformSettlement'],
  map: ['route', 'currentFloor', 'reachableNodes', 'gold', 'hpAndMaxHp'],
  battle: ['actorHpAndMaxHp', 'block', 'energy', 'intent', 'enemyIntentTooltip', 'cardText', 'enemyAction'],
  battleHud: ['energyOrbVisualQuality', 'energyZeroAndOvercharge', 'hudHierarchyAgainstV25'],
  battleMobileAim: ['multiEnemy', 'freeAim', 'lock', 'retarget', 'cancel', 'arrowDirection', 'visibleTipAtEndpoint'],
  rewards: ['gold', 'cardAddedOrSkipped', 'returnToMap'],
  cardChoice: ['readableChoices', 'clearSelection'],
  camp: ['healOrUpgrade', 'upgradeInformation'],
  shop: ['readableGoods', 'separatePrice', 'soldOrUnaffordable', 'leave'],
  event: ['readableText', 'clearChoices', 'result'], treasure: ['reward', 'continue'],
  result: ['outcome', 'statistics', 'restart', 'platformSettlement'],
  deck: ['ownedCards', 'upgrades', 'close'],
};

// Every screen is reviewed at the native base resolution on both input surfaces.
// These are human evidence checks, not conclusions from web screenshots.
for (const checks of Object.values(criticalUiChecks)) checks.push(
  'native1280x720', 'pcSafeArea', 'mobileSafeArea', 'fontAndLayers', 'input', 'capacityAndPerformance');

function matchesFrozenDesign(root, commit, files) {
  try {
    const physicalRoot = realpathSync.native(root);
    const git = args => spawnSync('git', ['--no-replace-objects', ...args],
      {cwd: physicalRoot, maxBuffer: 64 * 1024 * 1024});
    const revision = git(['rev-parse', '--show-prefix', 'HEAD']);
    const [prefix, head] = (revision.stdout ?? '').toString().split(/\r?\n/);
    if (revision.status !== 0 || prefix !== '' || head !== commit) return false;
    // Read the committed blobs directly: the local index can ignore worktree changes.
    return files.every(path => {
      const file = resolve(physicalRoot, path);
      if (inside(physicalRoot, file) !== file) return false;
      const blob = git(['cat-file', 'blob', `${commit}:${path}`]);
      if (blob.status !== 0) return false;
      const bytes = readFileSync(file);
      if (bytes.equals(blob.stdout)) return true;
      if (path === indexPath) {
        return bytes.toString('utf8').replaceAll('\r\n', '\n') ===
          blob.stdout.toString('utf8').replaceAll('\r\n', '\n');
      }
      const pointer = blob.stdout.length <= 256 &&
        /^version https:\/\/git-lfs\.github\.com\/spec\/v1\noid sha256:([0-9a-f]{64})\nsize ([1-9][0-9]*)\n$/.exec(blob.stdout.toString('utf8'));
      return Boolean(pointer && pointer[2] === String(bytes.length) && pointer[1] === sha256(bytes));
    });
  } catch {
    return false;
  }
}

export function reviewUiAcceptance(manifest, expected, {
  evidenceRoot=process.cwd(), baselineRoot=resolve('docs/design'), referenceRoot=resolve(baselineRoot,'../..'), references=[],
}={}) {
  const errors = [];
  const baselineFiles = new Set([indexPath]);
  if(!validate(manifest))errors.push(`Evidence schema: ${validate.errors.map(row=>row.instancePath+' '+row.message).join('; ')}`);
  const candidateHash=typeof expected==='string'?expected:expected.candidateHash;
  if(typeof expected!=='object'||!expected.buildId||!expected.runId||manifest.buildId!==expected.buildId||manifest.runId!==expected.runId||manifest.payloadDigest!==expected.payloadDigest)errors.push('Evidence does not match expected build/run/payload');
  if(!expected.baselineRevision||manifest.baselineRevision!==expected.baselineRevision)errors.push('Approved design revision changed or is missing');
  if (expected.designSourceCommit && manifest.designSourceCommit !== expected.designSourceCommit) {
    errors.push('Review does not match the frozen design source commit');
  }
  const targetVersion = expected.targetVersion ?? legacyVersion;
  const {current, inherited, approvals} = versionedApprovals(references, targetVersion);
  const versionReferences = [...current, ...inherited];
  const retired = versionReferences.filter(row => ['SUPERSEDED','REJECTED'].includes(row.status));
  const used=new Map(),images=new Set();
  for (const [screen, legacyChecks] of Object.entries(criticalUiChecks)) {
    const required = screen === 'character' && targetVersion === 'v2.2.0'
      ? legacyChecks.map(check => check === 'initialDeck' ? 'initialRelic' : check) : legacyChecks;
    const row = manifest.screens?.[screen];
    if (!row || row.status !== 'pass') { errors.push(`${screen}: ${row?.status || 'no review'}`); continue; }
    if (row.candidateHash !== candidateHash) errors.push(`${screen}: evidence belongs to another candidate`);
    if(row.runId!==manifest.runId||row.buildId!==manifest.buildId)errors.push(`${screen}: another build/run`);
    if(row.captureSource!=='official-client')errors.push(`${screen}: official client capture required; Simulator is separate evidence`);
    if(screen==='battleMobileAim'&&(row.deviceClass!=='phone'||row.inputMethod!=='touch'||!row.deviceModel?.trim()))errors.push(`${screen}: actual phone touch/device identity required`);
    const approved = approvals.find(entry => entry.acceptanceScreen === screen);
    const hadApproval = versionReferences.some(entry => entry.acceptanceScreen === screen);
    if (hadApproval && !approved) errors.push(`${screen}: current approved screen reference required`);
    const approvedImage = approved?.acceptanceImage;
    for(const [field,root] of [['baseline',approvedImage ? referenceRoot : baselineRoot],['screenshot',evidenceRoot]]) {
      try {
        if(!row[field])throw new Error('missing');
        if (typeof row[field] !== 'string' || !relativeImagePath.test(row[field])) throw new Error('relative path required');
        if (field === 'baseline' && approvedImage && row.baseline !== approvedImage.path) {
          throw new Error('approved screen reference required');
        }
        const record=fileRecord(resolve(root,row[field]),root);
        if(record.sha256!==row[`${field}Hash`])throw new Error('hash mismatch');
        if (field === 'baseline') {
          if (expected.designSourceCommit) {
            baselineFiles.add(relative(resolve(referenceRoot), resolve(root, row[field])).split(sep).join('/'));
          }
          if (approved && record.sha256 !== (approvedImage ?? approved.reference).sha256) {
            throw new Error('approved screen reference required');
          }
          if (retired.some(entry => [entry.reference?.sha256, entry.acceptanceImage?.sha256].includes(record.sha256))) {
            throw new Error('retired design reference');
          }
        }
        if(!images.has(record.path)){decodeImage(record.path);images.add(record.path);}
        if(field==='screenshot') {
          const previous=used.get(record.sha256);
          if(previous && (!row.sharedScreenshotReason || !manifest.screens[previous].sharedScreenshotReason))errors.push(`${screen}: shared screenshot requires explicit human explanation`);
          used.set(record.sha256,screen);
        }
      } catch(error) {errors.push(`${screen}: ${field} missing or invalid (${error.message})`);}
    }
    if (!row.reviewer?.trim() || !validDate(row.reviewedAt) || Date.parse(row.reviewedAt)>Date.now() || !row.reviewScope?.trim() || !row.operations?.length || !Array.isArray(row.unresolved) || row.unresolved.length) errors.push(`${screen}: screenshot comparison has not been reviewed completely`);
    for (const field of required) if (row.checks?.[field] !== true) errors.push(`${screen}: ${field} not verified in game`);
  }
  if (expected.designSourceCommit && !matchesFrozenDesign(referenceRoot, expected.designSourceCommit, [...baselineFiles])) {
    errors.push('The design index and baseline images must match the frozen source checkout in candidate.json');
  }
  return errors;
}

export function verifyUiCandidateInputs(receipt,candidateFile,{root=process.cwd()}={}) {
  verifyNativeCardArtReceipt(receipt.nativeCardArt,{root});
  const artOptions=artBuildOptionsFromReceipt(receipt);
  const candidate = fileRecord(candidateFile);
  if (receipt.candidate.sha256 !== candidate.sha256 ||
    receipt.payloadDigest !== payloadDigest(verifiedPayloadInputs(root, receipt, artOptions, sourceInputs))) {
    throw new Error('Candidate receipt/payload is stale');
  }
  verifyNativeCardArtReceipt(receipt.nativeCardArt,{root});
  return candidate;
}

// The CLI calls this only after verifying the payload, which includes package.json.
export function uiCandidateTargetVersion(receipt, root=process.cwd()) {
  const {version} = JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  if (typeof version !== 'string' || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)) {
    throw new Error('Candidate source package has no engineering version');
  }
  const targetVersion = `v${version}`;
  if (receipt.release !== undefined && receipt.release?.version !== targetVersion) {
    throw new Error('Candidate release version differs from the verified source package');
  }
  return targetVersion;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {positionals: paths, values} = parseArgs({allowPositionals: true, options: {'source-root': {type: 'string'}}});
  const candidateFile = paths.at(-1);
  if (!candidateFile || paths.length > 2) {
    throw new Error('Usage: node scripts/verify-ui-acceptance.mjs [--source-root <frozen-checkout>] [review.json] <candidate.gil>');
  }
  const sourceRoot = realpathSync.native(resolve(values['source-root'] ?? '.'));
  const baselineRoot = join(sourceRoot, 'docs/design');
  const manifestFile = paths.length === 2 ? paths[0] : join(baselineRoot, 'ui-acceptance.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const receipt=JSON.parse(readFileSync(join(dirname(resolve(candidateFile)),'candidate.json'),'utf8'));
  const startup=JSON.parse(readFileSync(join(dirname(resolve(candidateFile)),'startup-evidence.json'),'utf8'));
  const formal = receipt.release || receipt.receiptSchema === 'github-actions-gil-v1';
  if (formal && !/^[a-f0-9]{40}$/.test(receipt.sourceCommit ?? '')) {
    throw new Error('Formal UI acceptance requires the frozen source commit in candidate.json');
  }
  const designSourceCommit = formal ? receipt.sourceCommit : undefined;
  const candidate = verifyUiCandidateInputs(receipt, candidateFile, {root: sourceRoot});
  const hash = candidate.sha256;
  const targetVersion = uiCandidateTargetVersion(receipt, sourceRoot);
  const {expected, statusSnapshot} = startup;
  if (!expected || startup.candidateHash !== hash || startup.buildId !== receipt.buildId ||
    expected.candidateHash !== hash || expected.buildId !== receipt.buildId || expected.runId !== startup.runId ||
    typeof expected.mapPath !== 'string' || fileRecord(expected.mapPath).path !== candidate.path) {
    throw new Error('Startup evidence belongs to another candidate/build/run');
  }
  inside(dirname(resolve(candidateFile)), expected.runDir);
  const toolRoot=process.env.MILIASTRA_MCP_ROOT||'D:/MiliastraTools/genshin-miliastra-mcp';
  const {inspectDebugLog}=await import(pathToFileURL(join(toolRoot,'src/debug-log.mjs')));
  requireStartupEvidence(statusSnapshot,expected,{decodeLog:bytes=>inspectDebugLog(bytes,{limit:100000}),parserVersion:fileRecord(join(toolRoot,'src/debug-log.mjs')).sha256});
  const references = loadUiReferences(sourceRoot);
  const errors = reviewUiAcceptance(manifest,{candidateHash:hash,buildId:receipt.buildId,runId:startup.runId,
    payloadDigest:receipt.payloadDigest,targetVersion,designSourceCommit,baselineRevision:approvedDesignDigest(baselineRoot,references,targetVersion)},
    {evidenceRoot:expected.runDir,baselineRoot,referenceRoot:sourceRoot,references});
  if (errors.length) { console.error('UI acceptance incomplete:\n' + errors.map(row => `- ${row}`).join('\n')); process.exitCode = 1; }
  else console.log('Critical UI information/actions accepted against approved baseline for this exact candidate.');
}

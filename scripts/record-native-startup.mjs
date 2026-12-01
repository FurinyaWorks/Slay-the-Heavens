import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileRecord, inside, writeExclusive } from './evidence-files.mjs';
import { hostedCandidatePath } from './hosted-gil-receipt.mjs';
import { requireStartupEvidence } from './native-playtest-evidence.mjs';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const digest = /^[a-f0-9]{64}$/;

function downloadedCandidate(candidateFile, verifiedSha256) {
  if (!digest.test(verifiedSha256 ?? '')) throw Error('Supply the verified GIL SHA-256 from the formal Artifact.');
  const folder = dirname(resolve(candidateFile));
  const candidate = fileRecord(candidateFile, folder);
  const receipt = JSON.parse(readFileSync(inside(folder, join(folder, 'candidate.json')), 'utf8'));
  const release = /^(?:release|hotfix)\/(v\d+\.\d+\.\d+)$/.exec(receipt.sourceBranch ?? '');
  if (receipt.receiptSchema !== 'github-actions-gil-v1' || !release || receipt.release?.version !== release[1] ||
      receipt.sourceDirty !== false || receipt.liveWriteEnabled !== false ||
      !uuid.test(receipt.buildId ?? '') || !/^[a-f0-9]{40}$/.test(receipt.sourceCommit ?? '') ||
      receipt.staticCheck !== 'pass' || receipt.moduleReadback !== 'pass' || receipt.bgmGraphReadback?.status !== 'pass' ||
      candidate.path !== hostedCandidatePath(join(folder, 'candidate.json'), receipt) ||
      candidate.sha256 !== verifiedSha256 || receipt.sha256 !== verifiedSha256 ||
      receipt.candidate.sha256 !== verifiedSha256 || !candidate.bytes || receipt.candidate.bytes !== candidate.bytes) {
    throw Error('Downloaded GIL and formal hosted candidate receipt must match the verified Artifact.');
  }
  return { folder: dirname(candidate.path), candidate, buildId: receipt.buildId };
}

async function connectPlaytest(workspace) {
  if (process.platform !== 'win32') throw Error('Official startup capture requires the Windows client.');
  const toolRoot = process.env.MILIASTRA_MCP_ROOT || 'D:/MiliastraTools/genshin-miliastra-mcp';
  const sdk = join(toolRoot, 'node_modules/@modelcontextprotocol/sdk/dist/esm/client');
  const { Client } = await import(pathToFileURL(join(sdk, 'index.js')));
  const { StdioClientTransport } = await import(pathToFileURL(join(sdk, 'stdio.js')));
  const parser = fileRecord(join(toolRoot, 'src/debug-log.mjs'));
  const { inspectDebugLog } = await import(pathToFileURL(parser.path));
  const client = new Client({ name: 'abyss-hosted-native-startup', version: '1' });
  const python = process.env.MILIASTRA_PLAYTEST_PYTHON || process.env.MILIASTRA_PYTHON ||
    'C:/Users/Administrator/AppData/Local/Programs/Python/Python312/python.exe';
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(toolRoot, 'src/server.mjs')],
      env: { ...process.env, MILIASTRA_WORKSPACE: workspace, MILIASTRA_ALLOW_LIVE_WRITE: '0', MILIASTRA_PLAYTEST_PYTHON: python } }));
    for (const uri of ['miliastra://workflow', 'miliastra://platform-rules']) await client.readResource({ uri });
    return { client, decodeLog: bytes => inspectDebugLog(bytes, { limit: 100000 }), parserVersion: parser.sha256 };
  } catch (error) {
    await client.close();
    throw error;
  }
}

async function playtestCall(client, name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 });
  const data = result.structuredContent ?? JSON.parse(result.content.find(item => item.type === 'text').text);
  if (result.isError || !data || data.error && !data.state) throw Error(`${name}: ${data?.error ?? 'MCP request failed'}`);
  return data;
}

export async function recordNativeStartup(candidateFile, verifiedSha256, { connect = connectPlaytest } = {}) {
  const { folder, candidate, buildId } = downloadedCandidate(candidateFile, verifiedSha256);
  const evidenceFile = join(folder, 'startup-evidence.json');
  if (existsSync(evidenceFile)) throw Error('Startup evidence already exists. Use a fresh download directory for another run.');
  const workspace = mkdtempSync(join(folder, 'official-startup-'));
  const { client, decodeLog, parserVersion } = await connect(workspace);
  try {
    const startedAt = Date.now();
    const { runId, runDir } = await playtestCall(client, 'playtest_start', {
      mapPath: candidate.path, durationSeconds: 12, screenshotsAt: [2, 8], clientScriptLog: true, replaceSave: false,
    });
    if (!uuid.test(runId ?? '') || typeof runDir !== 'string' ||
        inside(workspace, runDir) !== join(workspace, 'playtests', runId)) {
      throw Error('Official startup run is outside the current candidate workspace.');
    }
    const expected = { runId, runDir, startedAt, mapPath: candidate.path, buildId, candidateHash: verifiedSha256 };
    const deadline = Date.now() + 240000;
    let status;
    do {
      status = await playtestCall(client, 'playtest_status', { runId, waitSeconds: 15, includeScreenshots: false, maxPrints: 2000 });
      if (status.runId !== runId) throw Error('Official startup status belongs to another run.');
      if (status.state !== 'starting' && status.state !== 'running') {
        const evidence = requireStartupEvidence(status, expected, { decodeLog, parserVersion });
        writeExclusive(evidenceFile, evidence);
        return { evidenceFile, evidence };
      }
    } while (Date.now() < deadline);
    throw Error(`Official startup run ${runId} is still active. Read its status before starting another run.`);
  } finally { await client.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 4) {
      throw Error('Usage: node scripts/record-native-startup.mjs <downloaded candidate.gil> <verified GIL SHA-256>');
    }
    const { evidenceFile } = await recordNativeStartup(process.argv[2], process.argv[3]);
    console.log(`Official startup evidence: ${evidenceFile}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

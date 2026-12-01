import test from 'node:test';
import assert from 'node:assert/strict';
import { auditRoleCapacityGate, auditRoadmap, auditPriorities, auditQueueOwners, auditMilestoneScope, auditProductAuthorization, auditCompetitionRoster, readTaskHeader } from '../scripts/verify-backlog-roadmap.mjs';

const competitionTitles = ['M3｜岩系旅行者第一幕与第二幕核心闭环验收', 'M4｜前两幕首局UI、输入、音画与性能'];
const competitionDecision = '最终选择仅岩系旅行者（Ironclad）完整玩通第一幕与第二幕并正常结算。';
const competitionScope = (decision = competitionDecision) => `# 比赛范围\n\n## 2026-10-29 比赛单角色收敛决策\n\n${decision}\n`;
const productAuthBody = [
  '权威产品意图见 [全局许愿规约](specs/product/sth-wish-canvas-2026-12-01.md)。',
  '- **授权推进范围**：',
  '  - **章节**：第一至第三幕（Act 1–3，含 `TASK-62` 解除审批阻塞），形成完整三幕冒险。',
  '  - **双五星精品职业**：岩系旅行者（`ironclad`）与伊涅芙（`defect`，基于 STS1 机器人卡池、充能球与集中等核心机制进行原神角色美术、命名与表现适配，不另行发明原创机制）。',
  '- **明确延期（保留源码与成果，未获正式开放授权）**：风系旅行者/猎人（Silent，`TASK-56`）、观者（Watcher）、雷电将军（`TASK-85`）、V4 原创职业（`TASK-96`/`TASK-97`）、隐藏第四幕（`TASK-64`）。',
].join('\n');
const productAuthSection = (body = productAuthBody) => `## 2026-12-01 产品授权决策：三幕与双五星职业（岩系旅行者 + 伊涅芙）\n\n${body}\n`;
const currentScope = ({ authBody = productAuthBody, decision = competitionDecision } = {}) =>
  `# 杀戮原塔2 · 产品范围\n\n${productAuthSection(authBody)}\n## 2026-10-29 比赛单角色收敛决策\n\n${decision}\n`;

const milestone = { 'm-2': 'M1', 'm-5': 'M4' };
const task = (id, extra = {}) => ({ id, status: 'To Do', milestone: 'm-5', assignees: ['@Codex'], ...extra });
test('CLI-written inline and block lists retain owner, milestone and parent identity', () => {
  for (const assignee of ['assignee: ["@Codex"]', "assignee:\r\n  - '@Codex'"]) {
    const parsed = readTaskHeader(`---\r\nid: TASK-10.5.1\r\nstatus: In Progress\r\n${assignee}\r\nmilestone: m-2\r\nparent_task_id: TASK-10.5\r\nlabels: []\r\n---\r\n`);
    assert.deepEqual(parsed.assignees, ['@Codex']);
    assert.equal(parsed.milestone, 'm-2');
    assert.equal(parsed.parentTaskId, 'TASK-10.5');
  }
});
test('a newly registered launch task cannot disappear from the roadmap', () => {
  const errors = auditRoadmap([task('TASK-4.2')], '### M4\n- TASK-4：总验收', milestone);
  assert.ok(errors.some(e => e.includes('TASK-4.2') && e.includes('排期')));
});
test('an unowned or malformed owner fails even when the task is scheduled', () => {
  for (const assignees of [[], ['--plan']]) {
    assert.ok(auditRoadmap([task('TASK-4.2', { assignees })], '### M4\n- TASK-4.2：背景', milestone).some(e => e.includes('负责人')));
  }
});
test('wrong milestone section and unknown milestone fail', () => {
  assert.ok(auditRoadmap([task('TASK-4.2')], '### M1\n- TASK-4.2：背景', milestone).length);
  assert.ok(auditRoadmap([task('TASK-4.2', { milestone: 'missing' })], '', milestone).length);
});
test('active children of a completed launch slice still require their own milestone', () => {
  const tasks = [task('TASK-10.5', { status: 'Done', milestone: 'm-2' }),
    task('TASK-10.5.1', { milestone: null, parentTaskId: 'TASK-10.5' })];
  assert.ok(auditRoadmap(tasks, '', milestone).some(e => e.includes('TASK-10.5.1') && e.includes('里程碑')));
});
test('completed slices and optional work do not become new launch blockers', () => {
  assert.deepEqual(auditRoadmap([task('TASK-25.1', { status: 'Done', assignees: [] }),
    task('TASK-45', { milestone: null, assignees: [] })], '', milestone), []);
});
test('valid launch tasks pass with exact IDs in their milestone section', () => {
  assert.deepEqual(auditRoadmap([task('TASK-4.2')], '### M4\n- TASK-4.2：背景', milestone), []);
});
test('scheduled launch roots remain audited after both milestone and owner are lost', () => {
  const errors = auditRoadmap([task('TASK-47', { milestone: null, assignees: [] })],
    '### M3\n- TASK-47：首发清单', milestone);
  assert.ok(errors.some(error => error.includes('TASK-47') && error.includes('里程碑')));
  assert.ok(errors.some(error => error.includes('TASK-47') && error.includes('负责人')));
});
test('milestone headings can include a human-readable explanation', () => {
  assert.deepEqual(auditRoadmap([task('TASK-4.2')], '### M4 达到正式作品品质\n- TASK-4.2：背景', milestone), []);
});

import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyBacklogRoadmap, verifyMilestoneScope } from '../scripts/verify-backlog-roadmap.mjs';

test('roadmap phase headings support an adjacent ASCII pipe without confusing phase prefixes', () => {
  assert.deepEqual(auditRoadmap([task('TASK-4.2')], '### M4|达到正式作品品质\n- TASK-4.2：背景', milestone), []);
  for (const heading of ['M40', 'M4x', 'M4other']) {
    assert.ok(auditRoadmap([task('TASK-4.2')], `### ${heading}\n- TASK-4.2：背景`, milestone)
      .some(error => error.includes('排期')));
  }
});

test('CLI milestone titles use phase identity rather than one display separator', t => {
  const root = mkdtempSync(join(tmpdir(), 'backlog-roadmap-title-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const directory of ['backlog/tasks', 'backlog/completed', 'backlog/milestones', 'docs']) {
    mkdirSync(join(root, directory), { recursive: true });
  }
  writeFileSync(join(root, 'backlog/tasks/task-4.2.md'), '---\nid: TASK-4.2\nstatus: To Do\npriority: medium\nmilestone: m-5\nassignee: ["@Codex"]\n---\n');
  writeFileSync(join(root, 'docs/MILESTONES.md'), '### M4\n- TASK-4.2：背景\n');
  for (const newline of ['\n', '\r\n']) for (const quote of ['', '"', "'"]) {
    for (const title of ['M4｜正式作品品质', 'M4|正式作品品质', 'M4 正式作品品质', 'M4：正式作品品质', 'M4: 正式作品品质', 'M4']) {
      writeFileSync(join(root, 'backlog/milestones/m-5.md'), ['---', 'id: m-5', `title: ${quote}${title}${quote}`, '---', ''].join(newline));
      assert.deepEqual(verifyBacklogRoadmap(root), [], `${quote}${title}${quote}, newline=${JSON.stringify(newline)}`);
    }
    for (const title of ['M40', 'M4x', 'M4other']) {
      writeFileSync(join(root, 'backlog/milestones/m-5.md'), ['---', 'id: m-5', `title: ${quote}${title}${quote}`, '---', ''].join(newline));
      assert.ok(verifyBacklogRoadmap(root).some(error => error.includes('里程碑')), title);
    }
  }
});

function backlogFixture(t, entries, roadmap = '') {
  const root = mkdtempSync(join(tmpdir(), 'backlog-id-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const directory of ['backlog/tasks', 'backlog/completed', 'backlog/milestones', 'docs']) {
    mkdirSync(join(root, directory), { recursive: true });
  }
  for (const [i, title] of competitionTitles.entries()) {
    writeFileSync(join(root, `backlog/milestones/m-${i + 4}.md`), `---\nid: m-${i + 4}\ntitle: ${title}\n---\n`);
  }
  writeFileSync(join(root, 'docs/SCOPE.md'), currentScope());
  writeFileSync(join(root, 'docs/MILESTONES.md'), roadmap);
  for (const [path, id, status = 'Done', metadata = ''] of entries) {
    const priority = /^priority:/m.test(metadata) ? '' : 'priority: medium\n';
    writeFileSync(join(root, path), `---\nid: ${id}\ntitle: 中文任务标题\nstatus: ${status}\n${priority}${metadata}---\n`);
  }
  return root;
}

const diagnosticPath = 'backlog/tasks/task-52.1 - 修复旧路线诊断的领奖步骤.md';
const hudPath = 'backlog/tasks/task-52.1 - 领取药水后立即刷新顶部药水栏.md';
const completedPath = 'backlog/completed/task-52.1 - 已完成切片.md';
const launchMetadata = 'milestone: m-5\nassignee: ["@Codex"]\n';
for (const [name, entries] of [
  ['two active tasks', [[diagnosticPath, 'TASK-52.1', 'In Progress', launchMetadata], [hudPath, 'TASK-52.1', 'To Do', launchMetadata]]],
  ['the two Done TASK-52.1 slices in the active directory', [[diagnosticPath, 'TASK-52.1'], [hudPath, 'TASK-52.1']]],
  ['active and completed tasks', [[diagnosticPath, 'TASK-52.1', 'In Progress', launchMetadata], [completedPath, 'TASK-52.1']]],
  ['two completed tasks', [[completedPath, 'TASK-52.1'], ['backlog/completed/task-52.1 - 另一历史切片.md', 'TASK-52.1']]],
  ['all three colliding files', [[diagnosticPath, 'TASK-52.1'], [hudPath, 'TASK-52.1'], [completedPath, 'TASK-52.1']]],
]) {
  test(`duplicate identity reports the ID and every file for ${name}`, t => {
    const root = backlogFixture(t, entries, '### M4\n- TASK-52.1：测试排期\n');
    const errors = verifyBacklogRoadmap(root);
    assert.ok(errors.some(error => /重复/.test(error) && error.includes('TASK-52.1')), errors.join('\n'));
    for (const [path] of entries) assert.ok(errors.some(error => error.includes(path)), `Missing file: ${path}`);
  });
}

test('duplicate identity follows native case, numeric padding and unprefixed ID semantics', t => {
  for (const [first, second, canonical] of [
    ['TASK-52.1', 'task-52.1', 'TASK-52.1'],
    ['TASK-52.1', 'TASK-052.01', 'TASK-52.1'],
    ['TASK-52.1', '052.001', 'TASK-52.1'],
    ['Feature-ABC', 'FEATURE-abc', 'FEATURE-ABC'],
    ['BUG-002.000', 'bug-2.0', 'BUG-2.0'],
  ]) {
    const root = backlogFixture(t, [[diagnosticPath, first], [completedPath, second]]);
    const errors = verifyBacklogRoadmap(root);
    assert.ok(errors.some(error => /重复/.test(error) && error.includes(canonical)), `${first} / ${second}: ${errors}`);
    for (const path of [diagnosticPath, completedPath]) assert.ok(errors.some(error => error.includes(path)), path);
  }
});

test('distinct prefixes, exact numeric segments and nonnumeric IDs remain valid', t => {
  const ids = ['TASK-52.1', 'TASK-52.2', 'BUG-52.1', 'Feature-ABC', 'Feature-DEF',
    'TASK-9007199254740992', 'TASK-9007199254740993', 'TASK-52.10'];
  const entries = ids.map((id, i) => [`backlog/tasks/task-${i} - 中文标题.md`, id]);
  entries.push(['backlog/completed/task-53 - 历史记录.md', 'TASK-53']);
  assert.deepEqual(verifyBacklogRoadmap(backlogFixture(t, entries)), []);
});

test('completed records participate only in identity checks, not active launch scheduling', t => {
  const root = backlogFixture(t, [
    ['backlog/completed/task-53 - 旧记录.md', 'TASK-53', 'Closed', 'milestone: archived-milestone\nassignee: []\n'],
    ['backlog/tasks/task-54 - 当前任务.md', 'TASK-54', 'In Progress', launchMetadata],
  ], '### M4\n- TASK-54：当前任务\n');
  assert.deepEqual(verifyBacklogRoadmap(root), []);
});

test('an active child still needs metadata when its launch parent is in completed', t => {
  const root = backlogFixture(t, [
    ['backlog/completed/task-53 - 已完成首发任务.md', 'TASK-53', 'Done', 'milestone: archived-milestone\n'],
    ['backlog/tasks/task-53.1 - 活动子任务.md', 'TASK-53.1', 'In Progress', 'parent_task_id: TASK-53\n'],
  ]);
  const errors = verifyBacklogRoadmap(root);
  assert.ok(errors.some(error => error.startsWith('TASK-53.1:') && error.includes('里程碑')), errors.join('\n'));
  assert.ok(errors.some(error => error.startsWith('TASK-53.1:') && error.includes('负责人')), errors.join('\n'));
  assert.equal(errors.length, 2, 'Only the active child is audited; the historical parent is not rescheduled');
});

test('the existing command exits nonzero and names both Done files on a duplicate ID', t => {
  const root = backlogFixture(t, [[diagnosticPath, 'TASK-52.1'], [hudPath, 'TASK-52.1']]);
  const script = fileURLToPath(new URL('../scripts/verify-backlog-roadmap.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /TASK-52\.1/);
  for (const path of [diagnosticPath, hudPath]) assert.ok(result.stderr.includes(path), path);
});

test('priority is read from the actual CLI header', () => {
  assert.equal(readTaskHeader('---\nid: TASK-1\npriority: high\n---\n').priority, 'high');
});
test('duplicate native metadata cannot silently disappear from the CLI task index',t=>{
  const root=backlogFixture(t,[['backlog/tasks/task-74.19.md','TASK-74.19','In Progress',
    'assignee: [Furinya]\nupdated_date: 2026-11-11\nupdated_date: 2026-11-10\n']]);
  assert.match(verifyBacklogRoadmap(root).join('\n'),/TASK-74\.19.*updated_date/);
});
test('checked AC cannot leave a task in progress and unchecked AC cannot claim Done',t=>{
  for(const [status,checked] of [['In Progress','x'],['Done',' ']]) {
    const root=backlogFixture(t,[['backlog/tasks/task-9.md','TASK-9',status,'assignee: [Furinya]\n']]);
    writeFileSync(join(root,'backlog/tasks/task-9.md'),
      `---\nid: TASK-9\nstatus: ${status}\npriority: medium\nassignee: [Furinya]\n---\n<!-- AC:BEGIN -->\n- [${checked}] #1 observable proof\n<!-- AC:END -->\n`);
    assert.match(verifyBacklogRoadmap(root).join('\n'),/TASK-9.*AC/);
  }
});
test('a completed diagnostic task cannot evade its evidence contract',t=>{
  const root=backlogFixture(t,[['backlog/completed/task-104.md','TASK-104','Done','labels: [product-diagnosis]\n']]);
  assert.match(verifyBacklogRoadmap(root).join('\n'),/产品诊断合同缺失/);
});
test('delivery verification must not turn started work back into an unstarted To Do',t=>{
  const root=backlogFixture(t,[['backlog/tasks/task-81.md','TASK-81','To Do',
    'assignee: [Furinya]\nlabels: [delivery-verify]\n']]);
  assert.match(verifyBacklogRoadmap(root).join('\n'),/TASK-81.*To Do/);
});

test('every current task needs a configured priority, including Done and optional tasks', () => {
  for (const status of ['To Do', 'In Progress', 'Blocked', 'Done']) {
    for (const priority of [null, '', 'urgent', undefined]) {
      assert.match(auditPriorities([task('TASK-1', { status, priority, milestone: null })]).join('\n'), /TASK-1.*优先级/);
    }
  }
  assert.deepEqual(auditPriorities(['high', 'medium', 'low'].map((priority, i) => task(`TASK-${i}`, { priority }))), []);
});

test('High is a bounded current queue rather than a label for all important work', () => {
  const high = Array.from({ length: 6 }, (_, i) => task(`TASK-${i}`, { priority: 'high' }));
  assert.deepEqual(auditPriorities(high.slice(0, 5)), []);
  const errors = auditPriorities(high);
  assert.match(errors.join('\n'), /6.*超过5项/);
  for (const entry of high) assert.ok(errors[0].includes(entry.id));
  assert.match(auditPriorities([task('TASK-9', { priority: 'high', status: 'Done' })]).join('\n'), /TASK-9.*已完成/);
});

test('the existing CLI fails on a missing priority and an overcrowded High queue', t => {
  const entries = Array.from({ length: 6 }, (_, i) => [`backlog/tasks/task-${i}.md`, `TASK-${i}`, 'To Do', 'priority: high\n']);
  const root = backlogFixture(t, entries);
  // One intentionally malformed record reproduces the GUI No Priority bucket.
  writeFileSync(join(root, 'backlog/tasks/no-priority.md'), '---\nid: TASK-99\nstatus: Done\n---\n');
  const script = fileURLToPath(new URL('../scripts/verify-backlog-roadmap.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /TASK-99.*优先级/);
  assert.match(result.stderr, /6.*超过5项/);
});

test('M3 and M4 enforce the confirmed Traveler-only two-act competition scope', () => {
  const valid = competitionTitles;
  assert.deepEqual(auditMilestoneScope(valid), []);
  for (const stale of ['M3｜第一幕首发内容齐备', 'M3｜四职业第一幕核心闭环验收',
    'M3｜第一幕与第二幕核心闭环验收', 'M3｜岩系旅行者第一幕与第二幕内容齐备', 'M3｜两职业第一幕与第二幕核心闭环验收', 'M3｜岩系旅行者与雷电将军第一幕与第二幕核心闭环验收',
    'M3｜四职业第一幕与第二幕核心闭环验收', 'M3｜八职业第一幕与第二幕核心闭环验收',
    'M3｜四职业及第一至隐藏第四幕内容齐备与通关验收', `${valid[0]}与四职业`, `${valid[0]}与八职业`,
    `${valid[0]}与全职业`, `${valid[0]}与第三幕`, `${valid[0]}与隐藏第四幕`]) {
    assert.match(auditMilestoneScope([stale, valid[1]]).join('\n'), /M3.*范围/, stale);
  }
  for (const stale of ['M4｜第一幕首局UI、输入、音画与性能', 'M4｜全职业与全章节正式作品品质',
    `${valid[1]}与第三幕`, `${valid[1]}与第四幕`, `${valid[1]}与四职业`, `${valid[1]}与八职业`, `${valid[1]}与全职业`]) {
    assert.match(auditMilestoneScope([valid[0], stale]).join('\n'), /M4.*范围/, stale);
  }
  for (const part of ['前两幕', '首局', 'UI', '输入', '音画', '性能']) {
    assert.match(auditMilestoneScope([valid[0], valid[1].replace(part, '')]).join('\n'), /M4.*范围/, part);
  }
  for (const part of ['岩系旅行者', '第一幕', '第二幕', '核心闭环']) {
    assert.match(auditMilestoneScope([valid[0].replace(part, ''), valid[1]]).join('\n'), /M3.*范围/, part);
  }
  for (const index of [0, 1]) {
    const stage = index === 0 ? /M3.*范围/ : /M4.*范围/;
    assert.match(auditMilestoneScope(valid.filter((_, i) => i !== index)).join('\n'), stage);
    assert.match(auditMilestoneScope([...valid, valid[index]]).join('\n'), stage);
  }
});

test('archived M7 and frozen M3/M4 remain auditable while only M8/M9 are active', () => {
  const active=['M8｜产品体验与核心特色','M9｜内容建设与扩充'];
  const archived=[...competitionTitles,'M6｜前两幕作品人工投稿与版本归档','M7｜工程架构与性能强化'];
  assert.deepEqual(auditMilestoneScope(active,archived),[]);
  assert.match(auditMilestoneScope(active,archived.filter(x=>!x.startsWith('M7'))).join('\n'),/M7.*归档/);
  assert.match(auditMilestoneScope([...active,'M7｜工程架构与性能强化'],archived).join('\n'),/M7.*活动/);
  assert.match(auditMilestoneScope(active,[competitionTitles[1],...archived.slice(2)]).join('\n'),/M3.*范围/);
  assert.match(auditMilestoneScope(active,[competitionTitles[0],...archived.slice(2)]).join('\n'),/M4.*范围/);
});

test('the public milestone is bound only to Traveler and preserves superseded history separately', () => {
  assert.deepEqual(auditCompetitionRoster(competitionScope()), []);
  assert.deepEqual(auditCompetitionRoster(competitionScope().replaceAll('\n', '\r\n')), []);
  for (const source of ['', `${competitionDecision}\n${competitionDecision}`,
    competitionDecision.replace('岩系旅行者（Ironclad）', '芙宁娜'),
    competitionDecision.replace('仅岩系旅行者（Ironclad）', '岩系旅行者（Ironclad）与雷电将军'),
    competitionDecision.replace('仅岩系旅行者（Ironclad）', '仅雷电将军'),
    competitionDecision.replace('仅', ''),
    competitionDecision.replace('（Ironclad）', ''),
    competitionDecision.replace('第一幕与第二幕', '第一幕'),
    competitionDecision.replace('第一幕与第二幕', '四幕')]) {
    assert.match(auditCompetitionRoster(competitionScope(source)).join('\n'), /M3.*职业合同/, source);
  }
  assert.match(auditCompetitionRoster(competitionDecision).join('\n'), /职业合同/, 'An unscoped sentence is not the current decision');
  assert.match(auditCompetitionRoster(`${competitionScope()}\n${competitionScope()}`).join('\n'), /职业合同/, 'Duplicate current sections are ambiguous');
  const history = `\n## 2026-10-28 比赛范围收缩决策（历史，已被10/29覆盖）\n最终选择岩系旅行者与雷电将军两职业完整玩通两幕。\n## 历史与Alpha/Dev\n四职业、八角色及第三/四幕代码、卡池和证据保留。\n${competitionDecision}\n`;
  assert.match(auditCompetitionRoster(competitionScope(competitionDecision.replace('岩系旅行者（Ironclad）', '芙宁娜')) + history).join('\n'), /职业合同/,
    'Historical Traveler mentions must not rescue a wrong current roster');
  assert.deepEqual(auditCompetitionRoster(competitionScope() + history), [], 'Historical rosters are not the current contract');
  assert.match(auditCompetitionRoster(history).join('\n'), /职业合同/, 'The superseded pair cannot stand in for a current policy');
});

test('the active 2026-12-01 product authorization enforces three acts, dual classes, wish-canvas link and explicit deferrals', () => {
  assert.deepEqual(auditProductAuthorization(currentScope()), []);
  assert.deepEqual(auditProductAuthorization(currentScope().replaceAll('\n', '\r\n')), []);
  assert.match(auditProductAuthorization(competitionScope()).join('\n'), /SCOPE.*2026-12-01/);
  assert.match(auditProductAuthorization(`${productAuthSection()}\n${productAuthSection()}`).join('\n'), /SCOPE.*2026-12-01/);
  for (const token of ['specs/product/sth-wish-canvas-2026-12-01.md', '第一至第三幕', 'Act 1–3', 'TASK-62', '岩系旅行者', 'ironclad', '伊涅芙', 'defect', 'Silent', 'TASK-56', 'Watcher', 'TASK-85', 'TASK-96', 'TASK-97', 'TASK-64']) {
    assert.match(auditProductAuthorization(currentScope({ authBody: productAuthBody.replace(token, '') })).join('\n'), /SCOPE.*2026-12-01/, `missing ${token}`);
  }
  for (const drifted of [
    productAuthBody.replace('伊涅芙（`defect`', '伊涅芙（`defect`）与凯亚（`kaeya`'),
    `${productAuthBody}\n  - **新增职业**：凯亚（\`kaeya\`）。`,
    `${productAuthBody}\n  * **新增职业**：凯亚（\`kaeya\`）。`,
    `${productAuthBody}\n  - **双五星精品职业**：凯亚（\`kaeya\`）。`,
    productAuthBody.replace('TASK-62', 'TASK-620'),
    productAuthBody.replace('sth-wish-canvas-2026-12-01.md', 'sth-wish-canvas-2026-12-01.md.bak'),
    productAuthBody.replace('TASK-56', 'TASK-560'),
  ]) {
    assert.match(auditProductAuthorization(currentScope({ authBody: drifted })).join('\n'), /SCOPE.*2026-12-01/, `drift accepted: ${drifted}`);
  }
  for (const forbidden of ['TASK-56', 'Silent', 'Watcher', 'TASK-85', 'TASK-96', 'TASK-97', 'TASK-64', '雷电将军', '隐藏第四幕']) {
    const leaked = productAuthBody.replace('形成完整三幕冒险。', `形成完整三幕冒险（含 ${forbidden}）。`);
    assert.match(auditProductAuthorization(currentScope({ authBody: leaked })).join('\n'), /SCOPE.*2026-12-01/, `leaked ${forbidden}`);
  }
});

test('the actual repository milestone, active 2026-12-01 authorization and historical roster pass together', () => {
  assert.deepEqual(verifyMilestoneScope(fileURLToPath(new URL('..', import.meta.url))), []);
});

test('the existing CLI validates the 2026-12-01 product authorization and rejects scope or historical roster drift', t => {
  const root = backlogFixture(t, []);
  const script = fileURLToPath(new URL('../scripts/verify-backlog-roadmap.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  const valid = run();
  assert.ifError(valid.error);
  assert.equal(valid.status, 0, valid.stdout + valid.stderr);
  assert.match(valid.stdout, /2026-12-01 三幕双五星职业（岩系旅行者 \+ 伊涅芙）产品授权与历史里程碑范围检查通过/);
  assert.doesNotMatch(valid.stdout, /仅岩系旅行者前两幕规划范围检查通过/);
  assert.match(valid.stdout, /不认证运行时准入、平台或实机/);
  for (const brokenAuth of [productAuthBody.replace('伊涅芙', '芙宁娜'), productAuthBody.replace('specs/product/sth-wish-canvas-2026-12-01.md', 'specs/other.md'), productAuthBody.replace('TASK-56', '')]) {
    writeFileSync(join(root, 'docs/SCOPE.md'), currentScope({ authBody: brokenAuth }));
    const invalid = run();
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr);
    assert.match(invalid.stderr, /SCOPE.*2026-12-01/);
  }
  for (const source of [competitionDecision.replace('岩系旅行者（Ironclad）', '芙宁娜'), competitionDecision.replace('仅岩系旅行者（Ironclad）', '岩系旅行者（Ironclad）与雷电将军')]) {
    writeFileSync(join(root, 'docs/SCOPE.md'), currentScope({ decision: source }) + `\n## 历史与Alpha/Dev\n${competitionDecision}\n`);
    const invalid = run();
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr);
    assert.match(invalid.stderr, /M3.*职业合同/);
  }
});

test('archived milestones still resolve for carry-over tasks and keep the frozen contract', t => {
  const root = backlogFixture(t, [['backlog/tasks/task-74.md', 'TASK-74', 'To Do',
    'priority: medium\nmilestone: m-5\nassignee: ["@Codex"]\n']], '### M4\n- TASK-74：承接候选\n');
  assert.deepEqual(verifyBacklogRoadmap(root), [], 'the fixture starts with m-5 active');
  assert.deepEqual(verifyMilestoneScope(root), [], 'M3 and M4 are both present while m-5 is active');
  mkdirSync(join(root, 'backlog/archive/milestones'), { recursive: true });
  renameSync(join(root, 'backlog/milestones/m-5.md'), join(root, 'backlog/archive/milestones/m-5.md'));
  assert.deepEqual(verifyBacklogRoadmap(root), [], 'archived M4 still maps carry-over tasks to the M4 roadmap section');
  assert.deepEqual(verifyMilestoneScope(root), [], 'archived M4 still satisfies the frozen M4 contract');
  rmSync(join(root, 'backlog/archive/milestones/m-5.md'));
  assert.ok(verifyMilestoneScope(root).some(error => /M4.*范围/.test(error)), 'losing the archive is a scope regression');
  assert.ok(verifyBacklogRoadmap(root).some(error => error.includes('TASK-74') && error.includes('里程碑')),
    'without the milestone record a carry-over task has no valid milestone');
});

test('archiving both current product stages cannot disable the active-stage contract', t => {
  const root=backlogFixture(t,[],'### M8\n### M9\n');
  const archive=join(root,'backlog/archive/milestones');
  mkdirSync(archive,{recursive:true});
  for(const [i,title] of ['M7｜工程架构与性能强化','M8｜产品体验与核心特色','M9｜内容建设与扩充'].entries())
    writeFileSync(join(archive,'m-'+(i+7)+'.md'),'---\nid: m-'+(i+7)+'\ntitle: '+title+'\n---\n');
  for(const i of [4,5])renameSync(join(root,'backlog/milestones/m-'+i+'.md'),join(archive,'m-'+i+'.md'));
  for(const verify of [verifyBacklogRoadmap,verifyMilestoneScope]){
    const errors=verify(root).join('\n');
    for(const stage of ['M8','M9'])assert.match(errors,new RegExp(stage));
  }
});

test('configured active M8/M9 cannot disappear after archiving M7', t => {
  const root=backlogFixture(t,[]);
  mkdirSync(join(root,'config'));
  writeFileSync(join(root,'config/task-intake.json'),JSON.stringify({currentMilestoneIds:['m-8','m-9']}));
  for(const verify of [verifyBacklogRoadmap,verifyMilestoneScope]){
    const errors=verify(root).join('\n');
    for(const stage of ['M8','M9'])assert.match(errors,new RegExp(stage));
  }
});

test('unfinished optional work needs an owner; historical Done records do not', () => {
  for (const status of ['To Do', 'In Progress', 'Blocked']) {
    for (const assignees of [[], [''], ['--append-plan']]) {
      assert.match(auditQueueOwners([task('TASK-26', { status, milestone: null, assignees })]).join('\n'), /TASK-26.*负责人/);
    }
  }
  assert.deepEqual(auditQueueOwners([task('TASK-26', { milestone: null }), task('TASK-2', { status: 'Done', assignees: [] })]), []);
});

test('M7 retirement and M8/M9 product scope are enforced',()=>{
  const active=[...competitionTitles,'M8｜产品体验与核心特色','M9｜内容建设与扩充'];
  const archive=['M7｜工程架构与性能强化'];
  assert.deepEqual(auditMilestoneScope(active,archive),[]);
  assert.match(auditMilestoneScope([...active,'M7｜工程架构与性能强化'],archive).join('\n'),/M7.*活动/);
  assert.match(auditMilestoneScope(active.slice(0,-1),archive).join('\n'),/M9/);
  assert.match(auditMilestoneScope(active,[]).join('\n'),/M7.*归档/);
  assert.match(auditMilestoneScope(active,['M7｜工程架构与其他']).join('\n'),/M7.*归档/);
});

test('historical Done M7 records remain while active product work uses M8/M9',()=>{
  const phases={...milestone,'m-8':'M8','m-9':'M9'};
  const tasks=[task('TASK-74',{status:'Done',milestone:'m-7'}),task('TASK-85',{milestone:'m-8'}),task('TASK-97',{milestone:'m-9'})];
  const plan='### M8\n- TASK-85：角色\n### M9\n- TASK-97：内容\n';
  assert.deepEqual(auditRoadmap(tasks,plan,phases),[]);
  assert.ok(auditRoadmap([task('TASK-74',{status:'In Progress',milestone:'m-7'})],plan,phases).length);
});

test('active native IDs are M8/M9 and cannot reactivate M7',async()=>{
  const {auditOrderedStageIds}=await import('../scripts/verify-backlog-roadmap.mjs');
  const good=[{id:'m-8',title:'M8｜产品体验与核心特色'},{id:'m-9',title:'M9｜内容建设与扩充'}];
  assert.deepEqual(auditOrderedStageIds(good),[]);
  assert.ok(auditOrderedStageIds([{...good[0],id:'m-9'},good[1]]).length);
  assert.match(auditOrderedStageIds([{id:'m-7',title:'M7｜工程架构与性能强化'},...good]).join('\n'),/M7.*归档/);
});

test('engineering maintenance parent remains unmilestoned while its product child is M8',()=>{
  const phases={'m-8':'M8'};
  const tasks=[task('TASK-74',{milestone:null}),task('TASK-74.1',{milestone:'m-8',parentTaskId:'TASK-74'})];
  assert.deepEqual(auditRoadmap(tasks,'### M8\n- TASK-74.1：展示证据\n',phases),[]);
});


test('unfinished tasks cannot keep retired M7 while Done history keeps its identity', t=>{
  const legacy='milestone: m-7\nassignee: ["@Codex"]\n';
  const root=backlogFixture(t,[['backlog/tasks/task-100.md','TASK-100','In Progress',legacy]]);
  assert.match(verifyBacklogRoadmap(root).join('\n'),/TASK-100.*M7/);
  const done=backlogFixture(t,[['backlog/tasks/task-74.md','TASK-74','Done',legacy]]);
  assert.deepEqual(verifyBacklogRoadmap(done),[]);
});

const role=(status='To Do',dependencies=['TASK-96','TASK-105'])=>({id:'TASK-97',status,dependencies});
const capacity=(status='To Do')=>({id:'TASK-105',status});
const design=(status='Done')=>({id:'TASK-96',status});

test('Backlog CLI block list parses the role expansion dependency',()=>{
  const source='---\nid: TASK-97\nstatus: To Do\nassignee:\n  - Furinya\ndependencies:\n  - TASK-105\n---\n';
  assert.deepEqual(readTaskHeader(source).dependencies,['TASK-105']);
  assert.deepEqual(readTaskHeader(source.replace('dependencies:\n  - TASK-105','dependencies: []')).dependencies,[]);
});
test('mass character rollout requires the exact capacity task, even when still queued',()=>{
  assert.deepEqual(auditRoleCapacityGate([role(),capacity()]),[]);
  assert.match(auditRoleCapacityGate([role('To Do',[]),capacity()]).join('\n'),/显式依赖/);
  assert.match(auditRoleCapacityGate([role()]).join('\n'),/缺少/);
});
test('mass rollout cannot start or complete before its concrete prerequisites close',()=>{
  for(const s of ['In Progress','Done'])
    assert.match(auditRoleCapacityGate([role(s),capacity('To Do'),design()]).join('\n'),/尚未完成/);
  assert.deepEqual(auditRoleCapacityGate([role('In Progress'),capacity('Done'),design()]),[]);
  assert.deepEqual(auditRoleCapacityGate([role('Done'),capacity('Done'),design()]),[]);
  assert.match(auditRoleCapacityGate([role('In Progress'),capacity('Done'),design('Blocked')]).join('\n'),/设计前置TASK-96尚未完成/);
});
test('unrelated release, single-character experiment and other milestones remain unblocked',()=>{
  assert.deepEqual(auditRoleCapacityGate([{id:'TASK-85',status:'In Progress'},{id:'TASK-103',status:'To Do'}]),[]);
  assert.deepEqual(auditRoleCapacityGate([role('Blocked'),capacity('To Do')]),[]);
});

test('mass rollout must retain the explicit design dependency, independently of capacity',()=>{
  assert.match(auditRoleCapacityGate([role('Blocked',['TASK-105']),capacity(),design('Blocked')]).join('\n'),/TASK-96.*设计|设计.*TASK-96/);
  assert.deepEqual(auditRoleCapacityGate([role('Blocked'),capacity(),design('Blocked')]),[]);
});

test('the existing backlog entrypoint rejects a broken graph but permits pending prerequisites',t=>{
  const root=backlogFixture(t,[
    ['backlog/tasks/task-1.md','TASK-1','To Do','assignee: [Furinya]\ndependencies: [TASK-2]\n'],
    ['backlog/tasks/task-2.md','TASK-2','Blocked','assignee: [Furinya]\ndependencies: []\n'],
  ]);
  assert.deepEqual(verifyBacklogRoadmap(root),[]);
  const target=join(root,'backlog/tasks/task-2.md');
  for(const [field,reason] of [['[TASK-99]',/missing/],['[TASK-1]',/cycle/],['TASK-1',/malformed/]]) {
    writeFileSync(target,`---\nid: TASK-2\nstatus: Blocked\npriority: medium\nassignee: [Furinya]\ndependencies: ${field}\n---\n`);
    assert.match(verifyBacklogRoadmap(root).join('\n'),reason,field);
  }
});

test('a malformed Done scalar cannot satisfy the design gate in the backlog entrypoint',t=>{
  for(const status of ['Done\n  Blocked','Done\nstatus : Blocked']) {
    const root=backlogFixture(t,[
      ['backlog/tasks/task-97.md','TASK-97','In Progress','assignee: [Furinya]\ndependencies: [TASK-96, TASK-105]\n'],
      ['backlog/tasks/task-96.md','TASK-96',status],
      ['backlog/completed/task-105.md','TASK-105','Done'],
    ]);
    assert.match(verifyBacklogRoadmap(root).join('\n'),/TASK-96.*metadata|TASK-96.*元数据/,status);
  }
});

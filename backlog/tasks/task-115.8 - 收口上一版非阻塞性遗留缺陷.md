---
id: TASK-115.8
title: 收口上一版非阻塞性遗留缺陷
status: In Progress
assignee:
  - '@Furinya'
created_date: '2026-11-25 21:02'
updated_date: '2026-11-29 14:49'
labels:
  - v2.2.0
  - release-scope
milestone: m-8
dependencies: []
references:
  - 'https://github.com/FurinyaWorks/Slay-the-Heavens/pull/969'
documentation:
  - docs/versions/V2.2.0-RELEASE.md
parent_task_id: TASK-115
priority: medium
type: task
ordinal: 220000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
情况：Hotfix 期间暂缓的小缺陷和现有任务需要回到当前 develop 核对。

任务：按线上对照与实际复现复用既有任务，记录修复和验收归属。

边界：严重玩法阻塞交对应 High 任务；历史测试工程故障交 Full 回归任务。

验收：见下方验收项和统一发布清单。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 遗留项明确现状和处置，纳入本版的修复通过定向测试与独审
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
本轮从 develop `accfabe49a33cdfb0686e0a202b05848e2c7f1bf` 在 `fork-a/docs/task-115-8-flight-evidence` 核对遗留缺陷和验收归属。用正式配置生成的离线 Host 复现 PC 与触屏呈现，以 `node --test tests/flight-description.test.mjs` 复核玩法，并运行 `npm run verify:backlog` 核对记录。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
两幕接地试制复验看到飞行状态图标为问号。独立诊断在原生桌面和触屏控件复现，飞行层数 3→2→1 与落地移除正常。已核对的羽翼图标用于无实体状态，独立飞行图形待批准。

在上述固定源码的正式配置离线 Host 中，桌面悬停和触屏点按均显示正确的飞行名称、层数与减伤说明。状态栏及详细面板取问号 `100114`，无实体继续使用羽翼 `105242`。三次未完全格挡的 6 点攻击各扣 3 点生命，飞行从 3→2→1→0 并移除状态图标。飞行说明定向测试 1/1 通过，独立飞行图形仍待批准。

[#969](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/969) 已合入 develop（`0a0d622a5740c705bea22758bef62f966148c4aa`），其快速鼠标拖放回归及后续设备、性能验收继续由 TASK-42.1 跟踪。
<!-- SECTION:NOTES:END -->

---
id: TASK-115.12
title: 记录可延期的非必要优化
status: To Do
assignee:
  - '@Furinya'
created_date: '2026-11-25T21:02:00Z'
updated_date: '2026-11-30T05:45:43Z'
labels:
  - release-deferral
  - deferred
  - maintenance
milestone: m-8
dependencies: []
documentation:
  - docs/versions/V2.2.0-RELEASE.md
parent_task_id: TASK-115
priority: low
type: task
ordinal: 224000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
情况：当前版本以必要的体验与发布门禁为范围。

任务：从已知候选中登记可独立延期的优化及依据。

边界：不纳入候选冻结依赖。

验收：见下方验收项和统一发布清单。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 明确延期归属和证据，保留历史任务及来源
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-26 已决定将 #932、#933、#909 及非本版内容移出发版依赖。目标 v2.3.0 为建议接续版本，届时在对应版本规划审定。固定 PR、开发 HEAD 与接续 Task 登记在正式版本规划的延期表，保留原分支和审查。

接续时从 #933 固定 HEAD 恢复 TASK-113 的身份、原验收与证据，复用实际实现并用当期候选完成 PC、手机和官方验证。#932 从固定 HEAD 恢复 TASK-103.6.1，由 TASK-103.6 对照已观察到的冷开/暖开权衡。

2026-11-30 路线图：接续 TASK-115.11 到期仍未完成的非阻断项，按原 TASK ID、PR、固定 SHA 与未验 AC 留存；#932、#933、#909 及非核心美术、地图、非战斗 UI 可独立交付。旧 v2.3.0 建议不再用于这些延期切片，成熟后分别定版。
<!-- SECTION:NOTES:END -->

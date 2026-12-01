---
id: TASK-119
title: 精简三仓分支治理并完成冷备收口
status: In Progress
assignee:
  - Furinya
created_date: '2026-12-01 08:42'
updated_date: '2026-12-01 08:59'
labels: []
dependencies: []
references:
  - 'https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1270'
documentation:
  - docs/STH-BRANCH-CLEANUP-2026-12-01.md
priority: medium
type: chore
ordinal: 235000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 已批准一次性归档历史分支和 PR。研发回归主仓 develop，两个 Fork 作为冷备。Builder 为本轮施工会话，范围为分支和 PR 操作、治理文档、相关 CI 与独审发布器。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 已关闭 20 个历史 PR，三仓仅余六条白名单分支；独有成果可通过固定引用找到。
- [ ] #2 现行 Ruleset 和 CI 验证通过，清理改动已合入主仓 develop。
- [ ] #3 两个 Fork 的 develop 与合入后主仓 SHA 一致并冻结。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
盘点并保全唯一提交。静默窗口内关闭历史 PR 和删除非白名单分支。对齐现行 Ruleset 后用正式 PR 交付清理，合入后同步并冻结两个 Fork。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
主仓初始 45 条分支和 20 个开放 PR，两份冷备初始 81 和 13 条分支。20 个历史 PR 均已关闭，76 个归档 Tag 已从 GitHub 读回。

批量操作读回后主仓保留 master、develop、release/v2.2.0、hotfix/v2.1.2，两个 Fork 各只有 develop。历史开放 PR 为零；76 个归档 Tag 和 20 个原生 PR HEAD ref 均可读回。
<!-- SECTION:NOTES:END -->

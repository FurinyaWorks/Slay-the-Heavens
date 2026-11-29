---
id: TASK-38.6
title: 修复手机商店遗物说明，让点空白可以关闭
status: In Progress
assignee:
  - Furinya
created_date: '2026-11-15 19:11'
updated_date: '2026-11-29 15:32'
labels:
  - mobile
  - playtest-20261115
  - p1
  - v2.0.0
milestone: m-8
dependencies: []
references:
  - docs/backlog-details/MOBILE-QA-20261115.md
  - TASK-4.10
parent_task_id: TASK-38
priority: medium
type: bug
ordinal: 177000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### 情况

点开商店遗物说明后，点空白仍挡住商品。IMG_1404 可对照布局，实际点按现象来自录音。

### 任务

核对 #672 与 #680 的现有处理，接回仍缺的说明关闭行为。

### 边界

空白触点只关闭最上层。保留购买、离店和相邻 PC、手柄行为。

### 验收

点开说明再点空白，确认旧说明和触点都清理干净，之后可正常查看、购买和离店。 使用同一候选完成原任务列出的回归、独立评审和手机验收。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 同页点遗物→关闭/点空白→再选其他物品、购和离店均正常，旧说明与旧焦点彻底回收。
- [ ] #2 点击空白只关闭顶层，绝不穿透到购买或出牌；手机点击、PC鼠标、手柄的相邻回归保留。
- [ ] #3 检查#672是否已覆盖，已覆盖则只补回归不重造；保存RED→GREEN、独立审查与同候选手机验收。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
先查最新develop、开放PR与现有实现，在真实状态/事件层复现问题并保存RED；仅对证实的根因做最小修复，提供GREEN/负控、独立复审与候选交付。没有同候选实体手机证据时AC保留未勾，遵守独立worktree、Backlog认领、CI与用户发版边界。

沿用 #776 的空白关闭链。以原生官方布局 Host 复现有归属的遗物背景触点串入 Buy，只修同商店的具名触点归属，并保留其他输入降级契约。验证只读地图覆盖、换商品、多指、取消、同 ID 新 Down、一次扣款和离店。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
依据2026-11-15用户两轮真机录音。P0/P1是体验严重度，非突破High队列上限的授权。逐字时间和截图映射见docs/backlog-details/MOBILE-QA-20261115.md。本PR仅登记任务，不代表Bug已修、代码或手机已验。

2026-11-29 认领回归切片：fork-a/fix/TASK-38.6-shop-relic-backdrop；BASE 8646f8927b272caef9c7d91b927fe038d0b1134b。#672 未合入；#680 已合旧 Release；#776 已把关闭与触点归属接入 develop。仅补官方生成 Host 的跨层触点、另选遗物、准确购买及离店回归，沿用原生产接线。定向验证：node --test --test-name-pattern="shop outside dismissal|official shop return|shop dismissal background" tests/node-ui-layout.test.mjs；同候选实体手机 AC 保持未勾。

本地候选基线更新至 5e1f4904b8cc532ad39d3fd5937b54e274f97c4d（#1212）。确实收到 Down 的商店遗物背景触点，其旧具名 Up/Click 在换价签、多指、取消、只读地图返回后均不能触发 Buy。真实生成布局和 GameUI 接线的离线回归证实原源失败、修复后通过；同一 ID 的新 Down 可正常购买。同候选独立评审、Hosted、官方导入/ready、实体手机待验，保留原 AC。
<!-- SECTION:NOTES:END -->

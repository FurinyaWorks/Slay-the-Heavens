---
id: TASK-122
title: 打通 Project Soul II 首期战斗样板并提交人工视觉验收
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-06 00:33'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 238000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Builder 为主控及卡牌、战斗、平台、预算分片，历史与参考研究独立验收。WriteScope 为 Reborn 现有战斗 UI、构建和资源入口、定向测试与现有规范。基线为 develop 5be2a56c。由产品负责人按本轮附件授权 Gate 0 和 Wave 1，第一次人工确认后另开会话推广。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 参考两份实录连续帧，取得基线画面、历史审计及双职业最坏活体账单
- [ ] #2 真实卡面移交、归堆拖尾、战斗打击及第一幕同构图动静态证据
- [ ] #3 离线峰值不超过 2000 且单容器不超过60，核心回放与依赖检查回归
- [ ] #4 隔离未验原生路径，记录官方导入、播放、Tween、设备与存储证据状态
- [ ] #5 独立审查，负责人肉眼拍板，有记录后另开会话进入 Wave 2
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
先锁定生产、参考与预算，再合并独立施工切片，在集成 SHA 复测并交付 5–15 秒战斗证据。未实测项保持未验。
<!-- SECTION:PLAN:END -->

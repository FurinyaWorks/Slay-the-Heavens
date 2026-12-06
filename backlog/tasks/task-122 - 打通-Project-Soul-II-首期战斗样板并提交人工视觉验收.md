---
id: TASK-122
title: 打通 Project Soul II 首期战斗样板并提交人工视觉验收
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-06 00:33'
updated_date: '2026-12-06 01:59'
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
- [x] #1 参考两份实录连续帧，取得基线画面、历史审计及双职业最坏活体账单
- [x] #2 真实卡面移交、归堆拖尾、战斗打击及第一幕同构图动静态证据
- [x] #3 离线峰值不超过 2000 且单容器不超过60，核心回放与依赖检查回归
- [x] #4 隔离未验原生路径，记录官方导入、播放、Tween、设备与存储证据状态
- [ ] #5 独立审查，负责人肉眼拍板，有记录后另开会话进入 Wave 2
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
先锁定生产、参考与预算，再合并独立施工切片，在集成 SHA 复测并交付 5–15 秒战斗证据。未实测项保持未验。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
产品负责人追加十个录像镜头的画面对照，允许战斗角色使用占位形象，保留审定的 CP1 卡框。实际生产树 e74defa5，冻结测试提交 58c983f0，分支 soul-ii/wave-1。双职业已覆盖选角、卡牌双向归堆、雨战、打击、死亡、首领召唤及幕布；视觉材料在原对话私有审阅包。最终可达高压样本 1991 活体、最多 60 个直接子控件，原生 GIL、手机和官方实机独立待验。状态条分页及可达路径的基线/候选、人工合成超限样例单列。下一步仅在负责人完成视觉裁决后推进推广和官方设备验收。

负责人已评审首轮画面，认可手牌拖尾，要求重做连续两斩。按双职业、敌方动作与雨景重新制作代表镜头，复测连打群攻的活体峰值。

负责人要求以已认可树林为参照，优化其他实际战场并完成代表技能。实际三幕现况为第二幕水道、第三幕复用了第二幕布景、收藏家专用庭院；本轮将第三幕切到独立遗迹并为第一幕六火亡魂制作专用祭坛，纳入普通战斗指令和峰值预算验收。
<!-- SECTION:NOTES:END -->

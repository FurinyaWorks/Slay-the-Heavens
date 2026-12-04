---
id: TASK-120
title: 降低生产 UI 控件开销并验证原生峰值
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-04 12:21'
updated_date: '2026-12-04 12:23'
labels: []
dependencies: []
references:
  - >-
    https://github.com/FurinyaWorks/Slay-the-Heavens/tree/7d2c6bc9550b862a14285006cc4bfff6635f5e34
priority: medium
type: enhancement
ordinal: 236000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Builder — Codex 主控协调。验证、布局、卡面与选角采用隔离分支及单文件单 Builder；逐片在续作记录内登记精确 WriteScope，并避让 PR #1306。

R — 生产 UI 当前布局定义过量，合法十牌战斗的现有分配表示即超预算。保留战斗核心、卡牌规则、存档、获准画面、A/B/C 和现有职业准入，以全流程原生存活峰值 P≤2,000 为发布门禁。
E — 领域层保留玩法、RNG 与存档所有权。UI 资源由页面 scope、租约 owner 和 generation 管理，销毁未确认仍计入活体。
A — 优先复用当前生成器、画质工厂和生命周期；先验证原生事件账，再推进可独立回滚的等价优化。
S — 定义侧 S/T/D 和运行侧 L/P 分账，采用生产 profile 官方材料和既有性能入口。
O — Wave 0 已完成。用户授权按 Gate 0③ 继续隔离验证，验证通过的独立切片按正常 PR 流程推进。官方/设备证据保留独立准入。
N — 默认/显式双职业分开，逐档，按实际候选身份固定布局、GIL、Lua、性能及视觉证据。
S — 保留核心结算、存档协议和冻结资产。单容器最多 60 个子节点，生产存档使用副本，正式平台发布由 Owner 执行。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 按相同生产配置和工具链冻结默认及显式双职业的 S/T/D、GIL 和包内 Lua，Wave 1 的 S≤5,000，性能及视觉不回归。
- [ ] #2 A/B/C 下十牌、合法最大敌人/状态/退场、选角交接及完整页面/弹窗轨迹使用原生事件账验证 P≤2,000、直接子节点≤60。
- [ ] #3 五轮跨页与 A→B→C→A 后无过期租约与孤儿，待销毁确认后归零。
- [ ] #4 同一最终有声 GIL 完成官方容量、负载和 PC/实体手机验收，GIL/Lua 与冷启动、切页、输入延迟不回归。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
已批准按 Gate 0③推进隔离验证和可独立验收的优化。目标分支 develop，初始基线 7d2c6bc9550b862a14285006cc4bfff6635f5e34；保存各片 BASE、HEAD 和合入树。
1. 验证 Builder：scripts/runtime-baseline/ 及对应测试。修复生成 Host 材质接线，记录原生形状实例的模拟事件；正式运行读回与设备证据保持独立。
2. 地图 Builder：scripts/build-ui.mjs、scripts/page-material-templates.mjs、src/lua/abyss_ui.lua、src/lua/abyss_map_ui.lua、src/lua/abyss_game_ui_view.lua、地图 edge pool 及定向测试。生产路线边按实际视口原生租借，核对滚动、跳跃、关闭与旧路径。
3. 药水 Builder：scripts/official-run-hud-components.mjs、tests/official-run-hud-reuse.test.mjs。逐状态验证保留命中与动态着色。
4. 卡面 Builder：scripts/card-quality-templates.mjs、必要的 src/lua/abyss_card_skin.lua 及 tests/card-quality-templates.test.mjs。验证 A/B/C、战斗满手、位置重排与显示状态。
5. 选角 Builder：src/lua/abyss_traveler_portraits.lua 及专用选角测试。验证销毁拒绝、快速返回、重选、首战和原有点击准备。
6. 各片经精确候选定向验证、独立审查和正常 PR 后合入，并继续量化剩余静态节点及保真峰值缺口。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Wave 0 本地有声 GIL 项目 S/T/D：默认 12,756/4,623/17,379；显式双职业 12,848/4,623/17,471。两个最大直子 60；原生 P 与官方设备 UNKNOWN/not_run。避让存档 PR #1306；当前留在 develop 工程范围。

独立验收（同种子、视口和输入，明确模拟或真机）：
- 药水 HUD 的空槽、非相邻占用、失能提示和点按/触摸保持原槽位与颜色；用药、弃药、取消、关闭重开各只触发应有命令。
- 卡槽维持十 UID、A/B/C、牌面和费用、无效提示、首尾命中、拖拽/取消和出牌飞牌详情；重排后仍指向原目标。
- 选角预热点击、取消、快速返回和双职业重选保持准入与画面，确认开局时冲突资源只在旧分配确认释放后创建，拒绝时可稳定重试或返回。
- 地图覆盖两端均在视口外但穿过视口的边、正反向高低速滚动、跳跃、重开、首尾与 Boss。节点点击、焦点、样式、裁剪和边界一致。
<!-- SECTION:NOTES:END -->

---
id: TASK-120
title: 降低生产 UI 控件开销并验证原生峰值
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-04 12:21'
updated_date: '2026-12-04 15:10'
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

Wave 1 本轮进度（目标 develop；该阶段 AC 仍待验证）。
已合入 #1370 Host 取证、#1368 药水 −160 S、#1369 手牌 −180 S、#1371 Match −168 S、#1372 选角肖像回收和 Lua 常量压缩；#1373 地图路段待实际合入校对，−1,131 S / +9 T；本片 #1374 卡图 Lua 等价压缩仅动 competition-lua-v4。
地图组合有声诊断候选固定 09fcb502532564b844cd22dc92c1b3517222346a。默认与显式双职业 GIL 项目 S/T/D 为 11,117/4,632/15,749 与 11,209/4,632/15,841，最大直接子节点 60。有声 GIL 16,786,405/17,294,041 B，包内 Lua 4,578,109/5,012,272 B。buildId、GIL 和 payload 哈希见 PR #1373。构建与 PR 树的生产输入相同，差异是 launch 库存测试。
同 seed 42 默认/显式双职业 Host 模型峰值 16,840→15,201 / 16,968→15,329，均确认退出模型归零。原生 P、完整合法峰值、官方容量、设备时延及画面仍无实测，保持 Wave 1。两份压缩卡图模块精确等价，单模块回写 GIL 另减 77,775/154,851 B，其它原生段和脚本逐字节一致，完整再打包与正式验收待后续候选绑定。
独立宝箱原型 42b45768afe74400c60077499bcb47daed3478d7 在 Host 冷态节省 408 S；实际原生 reparent、画面和销毁回执待证。下一动作是在挂载 API 与包体预算内，把宝箱接入现有 room owner，仍按固定定义和运行两个账本，避让 #1306。

续记：#1373 实际合入 c3159d157c1567cf48a91afd29c75e06ebb382dc，候选树 0c6dbb69cdbd54b2964253b6e2794f082163979e。两份有声 GIL 均用原始包内 413 Lua 和 79 模板完成离线 Host 回放，模型计数与组合源码实测一致。卡图单模块回写诊断的 GIL 为 16,708,630/17,139,190 B，Lua 总量 4,500,334/4,857,421 B，最大脚本均为 480,174 B。

### Wave 1 续作交接

- 当前 `develop` 产品候选为 `4398793cc41b5aa760fc3f1e875f0c5227971878`，树 `00d55845af27838c6fb6441403e7b9353601f933`。正式 profile 生成的定义 S/T/D 为默认 **4,736/7,888/12,624**，显式双职业 **4,945/7,888/12,833**。两档各 143 模板，最大直接子节点 60。S 在生成和以下原生读回口径均满足 5,000。 [当前源码](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/4398793cc41b5aa760fc3f1e875f0c5227971878)
- 同源正式有声 GIL 两档构建、原生读回及离线静态检查通过。均为 419 份 Lua、最大脚本 480,174 B、143 个模板、最大直子 60、静态 0 错误及 658 警告。项目 S 含 2 个原生包装控件，各档另有 14 个引擎内置控件单列。证据为各档 `audio/candidate.json`、`native-readback-final.json` 及汇总 `task120-threshold-readback/checkpoint-summary.json`。
  - 默认 S/T/D **4,738/7,888/12,626**，GIL **14,447,125 B**，包内 Lua **4,567,687 B**。buildId `204cb0e9-6305-4de9-aa26-cddae363970f`，SHA-256 `8b7ce662983d9845f15de650ff9b279583e8d35595e5c16ee359e6317bb70e27`，payload `4b9d83eb794e064e35229d42acf80d922e0d63cb06939908d4160838b0c9df70`。
  - 显式双职业 S/T/D **4,947/7,888/12,835**，GIL **14,970,428 B**，包内 Lua **4,924,774 B**。buildId `90c79523-b760-4b10-94b1-88d69619b7e4`，SHA-256 `bda1d4cfc9b30af7e7adac8c921a7475511242d53c7c1e4a45cae39f72abb634`，payload `34b869d6120859d75f4aa3815218101a7b7929443e1783539d79f31613882714`。
  - 上述 SHA-256 对应的两份 GIL 均已用包内布局和 Lua 通过离线 Host 六档回放。默认 A/B/C 模型峰值 9,266/9,047/8,596，双职业 9,511/9,292/8,841。各档与同源 Host 计数一致，创建与确认销毁配平，结束存活 0。证据为 `task120-threshold-readback/checkpoint-packed-matrix.json`。
- 较早的有声 GIL 双档检查点固定在 `1e8617d816f04039ea63ea8be695e4508c2a15df`。默认包 14,805,503 B，包内 Lua 4,528,777 B，buildId `dc3cea9b-ed57-40ef-9b41-ff049c84bda9`，SHA-256 `f4f4d24eccf3e74af373fbadd44f5e8804750dfd5a1f8755c553643d32151e19`。双职业包 15,337,766 B，包内 Lua 4,885,864 B，buildId `e8c51d79-74d1-4eab-a835-481b2072be3a`，SHA-256 `ad254a31991be1a01fb635b57e9f0395eb7ba152945e155966863b6ef5e8367e`。两包均为 417 份 Lua 和 112 模板。用各包内容跑 seed 42 的 B 档 Host，默认岩主峰值 9,847、创建/确认销毁各 26,063，双职业伊涅芙峰值 10,104、创建/确认销毁各 26,821，均退出归零。 [检查点源码](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/1e8617d816f04039ea63ea8be695e4508c2a15df)
- 独立源码 Host 检查点 `90d4d7a922fda4895e3dcd7e47713d92b06e3f1d` 已跑默认和双职业 A/B/C 六臂及双职业 B 交替选角重入，共七臂，均退出归零。之后 #1398（`e61e3c8ebb5beff4381b5b480a51cec92834c167`）给 Host 夹具补 Settings 发布等待。以下另列 `4398793` 的最终源码 Host。 [源码检查点](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/90d4d7a922fda4895e3dcd7e47713d92b06e3f1d) · [夹具修复](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1398)
- 当前 `4398793` 的 seed 42 源码生成 Host 矩阵六档及双职业 B 重入均通过。默认岩主 A/B/C 的模型峰值为 9,266/9,047/8,596，双职业伊涅芙为 9,511/9,292/8,841。双职业 B 重入为 9,292。七臂创建与确认销毁配平，结束存活 0。与 `90d4d7a` 同路六臂相比，每臂模型原生方法调用增加 4,976–5,302，属性写入增加 2,744–2,814。官方设备延迟仍待测。证据为 `verification-quality-matrix/bundle-4398793/replayed-matrix.json`、`identity.txt` 和逐臂事件账。
- WriteScope 承接现有 Builder 分工，以已合 PR 的文件清单和各片精确提交为准。合并范围与 #1306 保护范围核对无交集。借鉴 SAP 的递归计数、作用域和保留控件记账方法，续作只迁移证据字段。SAP 资产、布局、玩法与容量预算留在原项目。#1394 牌库关闭后退回标题的驻留优化保持 HOLD，Host 首次重开牌库由 8 增至 46 个模型帧，等同输入的重开就绪表现验证后再恢复该片。 [保护范围](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1306) · [留置切片](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1394)
- 接续由当前 Builder 维护此任务。Gate 2 的实际原生 P 为 `UNKNOWN`。官方容量/导入/负载、PC 与实体手机交互和官方画面对照均 `not_run`。原验收保留未勾。对最终同一份有声包补原生分配与确认销毁事件账，完成合法最大同屏、五轮跨页及 A→B→C→A、冷启动、切页及输入延迟，并记录官方画面对照。 [官方验收流程](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/4398793cc41b5aa760fc3f1e875f0c5227971878/docs/PLATFORM_LOAD.md)

### Wave 2 续作证据

- 五轮离线 Host 复用 `4398793cc41b5aa760fc3f1e875f0c5227971878` 两份最终有声 GIL 的读回模块与定义。默认 SHA-256 `8b7ce662983d9845f15de650ff9b279583e8d35595e5c16ee359e6317bb70e27`，双职业 SHA-256 `bda1d4cfc9b30af7e7adac8c921a7475511242d53c7c1e4a45cae39f72abb634`。组件测试夹具在 seed 42 的连接图上注入交替房型、固定遭遇与十张牌，并提供战斗结束输入。两档通过五轮战斗→奖励→地图→商店→战斗和 A→B→C→A，模型峰值 8,251/8,495，暖态 A 五轮与回切稳定为 8,075/8,319，创建与确认销毁配平，两个退出点均归零。每档第三轮注入两次 Destroy 拒绝，之后确认释放，31 个读点无脱树活体。证据为 `work/task120-wave2-lifecycle/{summary.json,default-events.json,dual-events.json}`。
- #1405 合入 `13b7ad62c6a36d12570527fb7853f993c31fab3f`。注入父挂接读回延迟时，标记范围的 `GetChildren` 由 97 降至 38，少 59 次。两臂均 12 个 Host 调度帧发布，控件事件顺序、模型峰值和退出归零一致。该差额只对应这一条离线故障路径。证据为 `work/passive-readback-pilot/comparison.json`。 [PR #1405](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1405)
- #1406 合入 `6d6dbc46c19882a9e69ddfe74c46d0f00db3f053`。两档各少 156 个布局常驻定义，模板数和 T 一致。配对的双职业 A 档源码 Host 冷启动峰值 6,924→6,768，十牌 6,954→6,798，暂停续战 9,256→9,100。三阶段均少 156。证据为 `work/noncombat-wave2-evidence/dual-A-composed{,-base}.events.json`。 [PR #1406](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1406)
- #1407 合入 `818767288bfb1356276bfa76f428ce56dbe10b81`，树 `c0ec3bf66660f181839c2b596182122674dbe3a8`。CP1 只减空模板节点，S 持平，两档 T 各减 9，模板登记仍为 143。生产形状十牌 Host 的 A/B/C 租赁各少 50/20/20 个模型节点。当前合入源码生成的 S/T/D 为默认 **4,580/7,879/12,459**，显式双职业 **4,789/7,879/12,668**，最大直接子节点 60。证据为 `work/cp1-empty-evidence/combined-comparison.json`。 [PR #1407](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1407)
- 当前已验证的两份最终有声 GIL 仍绑定 `4398793`。#1405–#1407 的合入源码尚未完整再打包并重跑上述两档。上述为指定夹具的模型与静态证据。原生 P 仍为 `UNKNOWN`，正式路线、设备时延、官方容量/负载及画面仍待验，现有验收保持未勾选。
<!-- SECTION:NOTES:END -->

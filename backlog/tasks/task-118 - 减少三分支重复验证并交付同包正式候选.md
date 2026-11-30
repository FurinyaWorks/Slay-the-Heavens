---
id: TASK-118
title: 减少三分支重复验证并交付同包正式候选
status: In Progress
assignee:
  - Furinya
created_date: '2026-11-29 13:10'
updated_date: '2026-11-30 09:04'
labels: []
dependencies: []
documentation:
  - docs/CI.md
  - docs/versions/GOVERNANCE.md
priority: medium
type: enhancement
ordinal: 226000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## 情况
普通交付的 PR、队列和合后 Full 叠加，Hotfix 目标缺统一准入，测试与产品证据多次重复录入。

## 任务
用现有 Quality、Licenses、独立 Review、Backlog、Release Plan 和 GIL 工件完成轻量化。

## 边界
维持测试和正式发布标准。v2.1.2 沿现有发布通道。实际准入和回退演练通过后才迁移生效保护。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 普通 develop、release 与 hotfix 目标受双平台 Fast 或风险 Full、静态检查及绑定当前组合的独立审查保护。
- [ ] #2 替代准入、陈旧证据负例与回退均验证后再撤日常队列，普通重复 Full 收敛，生产回流和冻结验证保持精确可追溯。
- [ ] #3 复用任务和版本记录完成冻结对账，正式 GIL 及回执保持同包用于正式性能、独立验收与发布。
- [ ] #4 用真实版本交付验证整链与反馈耗时，完成依赖清理后退役旧日常入口。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 从最新 develop 独立分片改三分支 Quality、独审及合后校验，旧路径在演练前仍可回退。
2. 收敛 GIL 触发与同包晋级，修复版本化 UI 核验，更新现有任务与版本总入口。
3. 分片复验和独立审查，按正式 PR 和 Ruleset 顺序逐步落地。先验证替代准入与陈旧证据拒绝，再撤队列，最后收敛普通 push Full。
4. 沿现有 Release Plan 用真实版本验证各项证据与指标。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-30 续接：#1184 本地实现 978c86cc34e4fbc98e58c1283b942a7883fe8a33 基于原 c72c13ae，从实际冻结 sourceCommit 读取批准索引和图片，两个工作目录同口径，换设计提交、脏索引和未跟踪图片拒绝。精确实现的直接验收 18/18、指引 15/15、构建卡面 27 通过及 1 原条件跳过。正式包 Windows 原下载目录、同次官方启动及手机验收待真实候选。#1183 双向工件复用在本地 5ee36f99a40477761b6f2472db306e1ea1969a79，实际控制器入口离线两向命中同一模拟工件、第二次不编译，改变 work-key 拒绝旧工件。两片等待 #1192 后按实际最终基线独审与准入。

旧入口对账：#1016 的发布/冻结及人工同包验收治理保留预合 aeb7b32b5798222f4d9f9131bd4870fa5d83ca5b；#1014 的获批本地正式原包归档和 #1059 的独立提测仍有独有范围，走同一 GIL 控制器顺序接续。#1025 保留批准和分片记录，旧 Hosted 控制器由 #1046 接续。#1029 已有三项等价历史证据回流，仍按原 PR 固定基线复核未接路径。#1018 的 Windows pack 实际失败及保留范围续在 TASK-74.20。

恢复复审：#1184 的目录别名和回执绝对路径两处问题在本地 1c35418957fce20ff3818b1026e1e9022c14647c 修复。精确提交定向 18/18，并以真实水合 LFS 图验证同根目录别名 1/1，独立复审通过。相对 develop 0f5c8dd4 的合并树 ff6c882773bf810b1c85a3aa35656a9e2632e31c 待主仓实际 BASE 重新绑定。已读回 release/v2.2.0@1f1349ca0 仍缺主菜单 acceptanceImage，须由真实 RC 的冻结批准稿解决。Windows 原下载目录、同次官方启动和手机验收仍待真实工件。

Owner 授权后的实际 develop 交付：#1192 squash 0a1dd711b39bbda72500b0f307d2465c768aded2，独审 6106742325 绑定真实合成树。#1183 squash 709d31ccc4b769c6f801ff9fd6480c582ac8154b，独审 6106825942，GIL/性能/归档 77/77、历史闭包 3/3，实际新旧控制器离线两向复用。两项已合入，Hosted 统一验证未验。主仓现有保护保持，日常队列只在替代准入真实验证后迁移。

本阶段源码交付完成：#1184 已按 Owner PR-only squash 合入 develop 0253ef40ec4915a4ff29ff9ba5796b81c7298e7f，独审 6106841417，精确路径与批准稿定向测试均通过。#1192、#1183、#1184 的 Hosted 合并验证待本轮统一补，三分支 Rulesets 和真实 RC 流程未标为已验。

2026-11-30 源码与验收对账：#1246 cc5a6c6f438bbade2a0626cc092642486cd3b588 已合，既有云端每日巡检已改用三仓只读库存。#1247 9be4fc2af9c500886cab33d642559a09360971fe 已合，独审 6107008875；Fast 本地 18 对 A/B 的新增开销 P90 为 562 ms，M4 Full 质量报告源码已合，完整指标和 Hosted 待验。#1248 a4275dfe508f1409bab7c99d58a71c99cf9a5b5c 已合，独审 6107022241；两个 R100、七份正式路径收据及行尾漂移负控通过，长测待统一 Hosted。替代准入与回退演练、正式 GIL 同包及官方设备验收仍待真实候选。 https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1247#pullrequestreview-6107008875 https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1248#pullrequestreview-6107022241

2026-11-30 #1251 已合 develop 5ebd0baa201ecae6562ac57deddf6f0431f332cc，独审 6107058538。本地交付与收工验收 118/118，自动收工缺证时保留，未发生真实删除。实时 Rulesets 仍对 develop 启用 Strict 和原生 Merge Queue，Hotfix 无专用规则；待真实替代准入、过期证据拒绝和回退演练后再迁移。Hosted 等统一实跑，正式 GIL 同包、官方启动及 Owner 真机仍待实际 RC。 https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1251#pullrequestreview-6107058538

2026-11-30 #1252 已合 develop 1314136c7c131cc7c23f771dce1cd5be6560e5f6，独审 6107078149；本地规则正反 10 项、原具名 9 项和冻结副本复验通过，现行队列保留。统一 Hosted Quality Full 46356574095、Licenses 46356573462 均为此精确 SHA 的 attempt 1，已发起并读回为 queued。等待真实结果和替代准入、回退验收后再迁移保护。 https://github.com/FurinyaWorks/Slay-the-Heavens/actions/runs/46356574095 https://github.com/FurinyaWorks/Slay-the-Heavens/actions/runs/46356573462

2026-11-30 #1255 已合 develop 622c393fe4bf43390ff8a299263bb13cd298ff24，独审 6107157736。旧 Quality 46356574095 排队，仅一个作业未分配 runner，取消请求已接受。替换 Full 46357956062 attempt 1 已绑定 622c393f，待结果。Licenses 46356573462 attempt 1@1314136c 继续使用，已比对审计引擎、工作流、素材和依赖闭包均无变化。Rule Suites 与 Actions 权限查询返回 HTTP 403，现有保护保留，真实替代准入的端到端正反例与回退待验。本地发布分支未触。 https://github.com/FurinyaWorks/Slay-the-Heavens/actions/runs/46357956062

2026-11-30 管理员接续：无队列本地正反验证中，仅移除队列收据会使旧 schema 9 保持未验。实际 GraphQL 仅固定 expectedHeadOid；同 HEAD 新增 hold 的模拟仍可能在撤销前原生合入，现有 --pause 仅撤自动合并请求和出队。原生 Draft 是候选，develop 规则集 25870651 的 Strict 和原生队列保持。管理员只在隔离版本 canary 实证可信来源绑定、普通和自动合并拒绝 Draft 及回退，再交一份证明。Hosted Full 46357956062 与 Licenses 46356573462 沿用原回执。

2026-11-30 接续：[#1259](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1259) 实合 `1e427c1f88b2e06ec32f5050a6cbc6203abd7d37`，仅从现有独审工件读取普通 Strict squash 的真实父、树与 push Full 观测证据。原准入、队列、合并和清理授权仍按现行机制。旧六条对账见 TASK-74.20，#1025 原证据见 TASK-115.10。管理员唯一接续点为 [#1260](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1260#issuecomment-7273617458) 的原交接楼，隔离 canary PR 已关闭，最终统一 Hosted 窗口待主控在该楼确认。

Licenses 输入对账 `1314136c` 至 `1e427c1f` 的 1963 条路径、类型、mode、blob 完全相同，规范化 SHA-256 `ac6350f7ee677a31f1e0fd55bc6d13462286da893d1644136dd3ecddbfd00935`。现有 Licenses 运行待成功，成功后可按此口径复用。正式 RC 仍须同候选证据。旧 Quality `622c393f` 的 scripts/tests 树与当前组合不同，不能用作最终 Full。用户层 hook 本地直跑 Stop 和 SubagentStop 均验证成功退出 0 且输出 0 字节，失败退出 2 且输出 209 字节。客户端实际激活按各客户端确认。
<!-- SECTION:NOTES:END -->

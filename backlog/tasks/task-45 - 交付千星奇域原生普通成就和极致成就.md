---
id: TASK-45
title: 交付千星奇域原生普通成就和极致成就
status: In Progress
assignee:
  - '@Furinya'
created_date: '2026-10-24T01:10:00Z'
updated_date: '2026-11-30 05:48'
labels:
  - post-release
  - achievements
  - P0
  - v2.3.0
milestone: m-8
dependencies: []
references:
  - docs/SCOPE.md
  - docs/TOOLCHAIN.md
  - 'https://github.com/CHNISam/Slay-the-Abyss/pull/147'
  - docs/backlog-details/TASK-45.md
  - docs/evidence/backlog-reconcile-20261114.md
  - 'https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1081'
  - 'https://act.mihoyo.com/ys/ugc/tutorial/detail/mh65jrr2yj3i'
  - >-
    https://github.com/FurinyaWorks/genshin-miliastra-mcp/blob/67772f2dc0150afc0925442c796beea9a9f89b87/knowledge/notes/native-persistence-integration.zh-CN.md
  - >-
    https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/tree/985346b545beba4a65e50c8b36aa6f858bc8b2eb/experiments/native-persistence-probe/achievements
  - >-
    https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/tree/3868c73d1d90/experiments/native-persistence-probe/achievements
priority: medium
type: feature
ordinal: 73000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 于 2026-11-25 确认创作者已达 Lv.4，旧等级阻塞解除。与性能版并行推进，目标紧接性能版交付，保留既有 v2.2.0 候选，成就 MINOR 使用 v2.3.0。用平台原生计数和极致成就，独立于 TASK-53 原生存档。先核对实际账号与项目权限、复用既有 MCP 写入读回结果并提交成就清单；Owner 逐项批准后接正式链路，必要配置可人工完成。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 先确认官方要求和账号实际权限，条件满足后才解除阻塞；不为此升级账号。
- [ ] #2 核对原版46项候选成就，列清达成条件、新名称和图标，逐项交你确认。
- [ ] #3 你确认后再实现；达成条件不缩水，解锁后下次玩还保留，并在游戏里验证。
- [ ] #4 历史比赛规则（已被 2026-11-30 路线图取代，保留原文）：保持权限阻塞，解除后按P1安排，不挡10月30日首发或11月2日投稿。
- [ ] #5 千星奇域关卡原生成就须保证正常、可重复游玩下全部可达，并能实际领取平台认可的「极致成就」；不能因永久错过、不可达条件或判定错误使玩家无法全成就，须以官方客户端实测验收。
- [ ] #6 首局前 5 分钟自然可获得 1–2 个普通成就。至少 5 个普通成就均在正式可玩两幕内正常可达，跨局保留，可查看、可领取，集齐后极致成就和平台奖励链路经官方同候选实机验通。
- [ ] #7 同候选核验重开、返回主页和正常结算，补齐性能版遗留缺口，并核对重复结算不会误发成就。
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-10-27队列复核：补齐有效负责人Furinya；Low候选仍不占当前冲刺，不因指定负责人自动启动新功能。

2026-10-28用户确认范围变更：当前比赛只覆盖第一幕、第二幕，优先前10分钟体验；第三幕/隐藏第四幕/真结局及依赖退出续玩、跨局进度、历史解锁或跨局留卡的内容退出比赛必做，保留为无新截止日的未来候选。四职业及已批准原创角色要求不变。同局跨房间、第一幕到第二幕的资源与随机流、内存快照/回滚和本局结算保留；源码/候选/平台/实机仍分层，未完成状态不因范围调整改变。

2026-11-14按用户队列清理授权归档：成就与跨局持久化已由SCOPE现行决定移出当前范围，账号能力未获批；未来权限与批准具备后恢复。

2026-11-28 对账：等级等待已解除。保留 Blocked，实际原生成就权限及清单批准仍缺；解锁保留依原生成就实际能力验证，单独核验所需存档能力，不以局内存档资格推定成就可用。

2026-11-30 路线图：AC4 中历史比赛/P1/等级阻塞规则已被本轮用户授权取代，原文留作历史。46 项仍为清单审查候选，首发只启用经 Owner 批准、当前正式两幕可达的集合。平台实际权限及正式项目原生配置待实核。

上线满 7 天后，若性能负评趋零、推荐率达到 88%–90% 内部目标区间且样本具有参考价值，提醒 Owner 重新评估封面与集中宣发，由 Owner 决定是否解冻。

MCP 已验证官方编辑器普通成就配置及读回；Owner 测试发布的 EXP 成就已解锁并在下一会话玩家页可见。正式项目需提交两幕可达清单，Owner 批准后绑定同关卡同 GIL 的序列与规则，使用 MCP 复用工具加必要的人工注册。生产候选、正式项目配置、极致奖励及同包跨局仍待验。成就子代理先复核现有隔离探针与提交结算事实入口。

隔离复验：MCP 67772f2d 与 Fork A 3868c73d1d90 启动实际 stdio，入场查询写入/读回、挂载和错误绑定共 4 项通过。只写隔离副本；本轮未作官方导入或实机。
<!-- SECTION:NOTES:END -->

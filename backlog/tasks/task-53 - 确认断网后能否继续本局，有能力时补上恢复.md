---
id: TASK-53
title: 优先核验局内持久存档与离开后续玩
status: In Progress
assignee:
  - '@Furinya'
created_date: '2026-10-24T15:48:00Z'
updated_date: '2026-11-30T05:47:31Z'
labels:
  - post-release
  - platform-capability
  - persistence-dependent
  - P1
  - v2.6.0
milestone: m-9
dependencies: []
references:
  - docs/TOOLCHAIN.md
  - src/lua/abyss_ui.lua
  - src/lua/abyss_game_ui.lua
  - https://act.mihoyo.com/ys/ugc/tutorial/detail/mhzcw29qjjma
  - docs/backlog-details/MOBILE-QA-20261028.md
  - docs/evidence/backlog-reconcile-20261114.md
  - https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1081
  - https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1083
  - >-
    https://github.com/FurinyaWorks/genshin-miliastra-mcp/blob/67772f2dc0150afc0925442c796beea9a9f89b87/knowledge/notes/native-persistence-integration.zh-CN.md
priority: medium
type: feature
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 于 2026-11-25 确认千星奇域创作者已达 Lv.4，解除等待等级的阻塞。优先核对官方规则与当前账号、项目的实际存档读写权限，区分短暂断线重连、同实例切后台、离开后重进和系统回收。权限核实后按既有范围推进本局恢复及同候选实测。跨局留卡、Neow 上局历史、Boss 历史仍需各自授权和验证；本轮已授权正式两幕胜利的 A1–A14 解锁，由 TASK-117.6 实施。沿用官方能力，本项独立于当前发版。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 核对并记录官方断线重连、局内存档能力及账号实际权限，区分短暂重连和离开后重进；现有资料所述Lv.4仍需官方复核。
- [ ] #2 能力可用时补齐恢复，并以同一候选实测断网后关键进度一致；不可用时记录限制和依据，不能把完成记录当作恢复功能通过。
- [ ] #3 不为本项升级账号，不阻塞10月30日首投，不改现有必过里程碑。
- [ ] #4 未来另行授权后核对Boss已见历史、跨局Boss资格和历史provider；比赛当前策略须明确，不能声称平台已经全解锁或要求持久化后端。
- [ ] #5 未来能力具备并另获授权后，再评估跨局留卡、Neow上局历史、胜利资格/解锁和恢复；当前不伪造provider、默认历史或存储，不作为比赛必做。
- [ ] #6 同正式候选通过离关续玩、跨局恢复、真实原生读写、旧存档与失败恢复的 PC 和实体手机验收；提供统一存档契约供 TASK-117.6 消费。
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-10-27队列复核：补齐有效负责人Furinya；Low候选仍不占当前冲刺，不因指定负责人自动启动新功能。

2026-10-28用户确认范围变更：当前比赛只覆盖第一幕、第二幕，优先前10分钟体验；第三幕/隐藏第四幕/真结局及依赖退出续玩、跨局进度、历史解锁或跨局留卡的内容退出比赛必做，保留为无新截止日的未来候选。四职业及已批准原创角色要求不变。同局跨房间、第一幕到第二幕的资源与随机流、内存快照/回滚和本局结算保留；源码/候选/平台/实机仍分层，未完成状态不因范围调整改变。

PR #304记录退出丢进度风险；跨局持久恢复仍为未来事项，同实例恢复问题不得忽略。

PR #304：手机试玩短暂离开后丢进度，是否同实例、重建或断线未知；源码缺持久恢复，PC具体表现未测。分别记录同实例恢复与跨局恢复。

2026-10-29 生命周期证据承接附件§1与§9：区分同实例切后台、短暂断网重连、退关重进、系统回收，记录实际候选、设备、权限、Run身份、牌UID/升级、遗物次数及随机状态；同实例暂停须保留同一Run及本局进度，重建不能用从零开局伪装继续。当前Blocked/Medium是既有PR306提交的导入差量，不是本次新增重分类；持久恢复仍不在比赛关键路径，不升级Lv.4、不新增服务器/外部存储、不承诺退出续玩，不扩为跨局历史系统。

2026-10-31 PR409明确：额外四Boss已有战斗实现；延期项是真实历史provider及正常跨局解锁，非当期M3 Bug。权限具备且另获授权后核验未见/部分已见/全部已见；不硬设全解锁、不引入存储后端。

2026-11-14按用户队列清理授权归档：持久恢复已由SCOPE排除当前范围；同实例中断恢复继续由TASK-76.1与TASK-38承接，不删运行时状态。

2026-11-28 对账：自归档恢复。Lv.4 已确认，AC #1 的官方规则及账号/项目实际读写仍待验；AC #2 的恢复实现及同候选设备验收仍待完成。会话内菜单续局由 TASK-107 承接，同实例中断仍见 TASK-76.1 与 TASK-38。局内恢复优先于跨局历史和成就。

2026-11-30 路线图：Owner 已确认 Lv.4，项目真实原生存档字段、共享读写和续玩仍需核验；可与其他版本并行。既有比赛边界为历史，原生成就走平台原生链路独立推进。
<!-- SECTION:NOTES:END -->

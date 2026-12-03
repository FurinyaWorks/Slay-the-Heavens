# 交接说明

当前任务和未验 AC 查 Backlog，执行入口见 [任务执行](TASK_EXECUTION.md)，v2 来源及候选证据见 [版本交接](versions/V2-RELEASE-HANDOFF.md)。

> 以下为按原文保留的时点记录，各节中的「当前」、日期、模型分工和阶段指令均以该记录日期为准。既有证据与未验收项可继续引用。


**当前任务协作：已取消 Sprint。** 新任务按[任务执行](TASK_EXECUTION.md)核对 Backlog、实际依赖、独立审批、PR 与文件所有权，不再以周日期或 M7→M8→M9 阶段顺序限制领取；`task:pick` 仅作身份/状态/明确审批的只读初查。下文 Sprint 窗口、阶段封锁与窄并行例外保留为历史；TASK-85/96/97/62/64 等具体批准、已认领工作、未验 AC、独立评审和分支保护继续适用。

**2026-11-06 M7 最后一轮收口：** PR521、530已合；PR531现已人工squash至develop `73aabce8`，实际父提交和源码树与当前HEAD的完整PR Full及独审一致。人工例外只免重复队列等待，六项Required和原生队列保护已原样恢复；合后Full另以该实际SHA的交付回执核验，不能把人工例外记成Fast队列成功。完整依赖图、全部函数复杂度和状态/RNG/事件/回滚证据见[有限核心切片](backlog-details/M7-FINAL-CORE-20261106.md)与[完整测量](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m7-final-core-20261106.json)，成绩单只采用实际develop重新采集的结果。

本轮到此停止主动扩张M7架构范围，残余依赖环和高复杂度按真实风险归Furinya后续常规维护，不以清零为由继续占用游戏主线。PR523、527、529已按替代关系关闭；527未合的Jaw成果及526依赖的旧分支保留。成本与可见性研究的既有成果可恢复保存，不再追加实验、并发调优或30分钟Full总耗时目标。开发重心转回可玩版本和M8已排定范围，既有完整回归、安全门禁及失败阻断继续生效。

Fast首次真实样本必须分别核对双平台收据、当前独审、原生队列组合Full、实际squash和合后Full；源码、配置或文档不代替运行证据。本条交接仅属纯文字安全样本，业务回归选集为零，其双平台治理通过不代表源码选测样本已经充分。以下候选、阶段与计时记录均保留为历史，不覆盖本轮优先级。

**2026-11-06 当前工程接续：** PR516成果已随PR520合入`dedb9ed5`，三事件Full及原`merged_passed`闭环，74.17/18经CLI收口。父74因74.19/20保持In Progress；六个Actor/Combat核心职责及纯Power叶模块已本地验证、精确独审，现接入原入口暂停后的PR521组合，当前HEAD Full与实际合后验收仍待。100/101另由已有PR522/523承接，不重复领取。用户指定顺序为**架构→多agent协作→速度**；已合基线Required-wall为35:02，稳定30分钟及自然Fast仍未达。交付历史见[复核](backlog-details/M7-DELIVERY-20261106.md)，本批实现与残余见[核心切片](backlog-details/M7-CORE-LIFECYCLE-20261106.md)。下段为上一轮候选历史状态。

**2026-11-05 当前工程接续：** 本批基线为PR515实际合入的87c944f3，原收口记录保留。TASK-74因74.17/74.18重开In Progress。PR516的41a99579来源Full通过，但同树原生队列Windows1在JS和Lua成功后耗尽原30分钟作业预算，自动合并已由原入口暂停并读回。75.6经准入承接完整成功计时校准；完整Linux成本另使原9片失败，最终选择16Windows/12POSIX、Full33、POSIX cap6，原预算、安全和完整覆盖保持。新候选及实际合后Full仍待，稳定30分钟目标未达。GameUI、drain和CI证据见[本批附件](backlog-details/M7-HOST-BATCH-20261105.md)。此前四项查询/加载任务保持Done，原schema3回执及归档见[补充证据](backlog-details/M7-QUERY-CLOSEOUT-20261105.md)。

**PR515历史收尾复核：** 已合PR514的精确源码树、PR/队列/push完整CI及当轮独审均通过，TASK-74及74.14/15/16、75.2当时通过CLI收口。TASK-75/81继续In Progress：该轮Required-wall 30分02秒、前次33分04秒，100次Quality为0个实际Fast，稳定30分钟与20样本未达；当轮无新设备证据。详见[原交付复核](backlog-details/M7-CLOSEOUT-20261105.md)。

**2026-11-03 当前唯一编号：** M7 工程架构/性能（m-7，原 M9）→ M8 体验与自研职业（m-8，原 M7）→ M9 内容扩充（m-9，原 M8）。工程任务 TASK-74/74.3/74.4/74.5/75/81 不重建；M8 增补14项旧 M4 体验待验任务。原 AC、owner、状态及 Git 历史不因迁移自动完成，既有 PR #490/#491 须按新编号 rebase/验收，禁止重复领取。

**本周 11/3–11/9 先做 M7。** M8 仅已批准明确修复可低风险并行，TASK-85/96 除已认领 PR #491 的离线切片外禁止自行续领；M9 暂缓。Agent 必须先看 [Sprint 准入](SPRINT_EXECUTION.md) 并运行 `npm run task:pick -- TASK-编号`，再查在途 PR 和工作树；不能仅凭无依赖或旧 Medium 优先级抢任务。

## 2026-11-02 当前排期：先做 M4 非设计工程

优先处理 M4 非美术、非交互设计的部分：已有明确缺陷、性能、稳定性与现有方案验证继续推进。美术、交互与动效新方案先取得 [TASK-95 工具对照实验](../backlog/tasks/task-95%20-%20对照验证美术、交互与动效设计工具.md) 的适用样品与结论，再进入对应正式优化；不将实验设为整个 M4 或混合任务的串行前置。未来纯设计优化子任务显式依赖 TASK-95 并引用对应 Go 结论，不能只凭试过工具或任务 Done 就放行。

| 先取得实验结论的范围 | 不等待实验的范围 |
| --- | --- |
| TASK-25 新增/重做源美术；TASK-29.1 新增动效方案 | 批准卡框还原、现成资产接线、立绘退化等明确缺陷、已实现演出的试听/设备验收 |
| TASK-4.12 神像成品与对话整体新方案；TASK-4.13 地图整体视觉交互新方案 | 恩赐说明、入口/分支、地图滚动/裁剪/命中及合法路径缺陷 |
| TASK-4.16 新的信息架构与整体交互方案 | 菜单关闭/返回/入口误导/穿透，以及输入、可读性、计时、性能与稳定性修复 |

复用 TASK-93 已有样品；TASK-94 已在 PR462 交付同源图元基线，仍是独立技术研究，不是全 M4 的前置；正式资产容量和设备验收沿 TASK-10.1.2，不重复建实验或降低门槛。TASK-95 当前仅登记为 To Do，由用户继续试 AI Studio；Grok/Cursor 本轮不投入，Antigravity bug 是对照任务内的阻塞子项，不要求所有候选都测。没有启动登录、付费、安装、项目上传、用户桌面操作或发版。

TASK-95 同时承接 DRAFT-7 / PR423 的五条原生交互与动效流程验收，作为当前统一工具对照入口；草案原文保留，不另开重复执行。

以下 11/1 的“不重启 TASK-93/94”是当时决定，已由后续 TASK-94 离线小切片授权及本节排期覆盖；历史交付事实和未验证 AC 不变。

## 2026-11-01 M3 交付收口，转入 M4（历史）

Owner 本轮确认 v1.0.0 已打 Tag、合入 master，要求结束该轮交付并收尾进入 M4。不再将旧“等待打包回执”作为当前开发阻塞，也不重复打包、移动 Tag 或重做已交付实现。此次阶段确认不补造逐项技术验收记录，不代表另行确认赛事报名。

M3 已完成任务和证据保留；剩余 7 项界面/输入体验工作转 M4，10 项严格内容与同候选验证余项转 M5，原状态和未勾 AC 保留。具体分组见 [阶段安排](MILESTONES.md#各阶段还要做的任务)。M4 优先已有体验任务及 11/1 三项 Minor，不重做已交付算法，不重启 TASK-93/94 美术技术研究或未来职业实验。TASK-93 首轮成果保全后停止占用进行中，后续研究沿 TASK-94 的延期决定。

以下按日期记录为历史证据，旧“主攻 M3”“尚未合并”和候选等待状态不覆盖本节；未验证细项仍可追溯，不能把历史缺证改成测试成功。

## 2026-10-31 开发反馈与历史验收

日常在 Agent 隔离环境按[影响选测](CI-FAST.md)，并按未映射依赖和实际风险补足验证。工程采集在一次调用内复用新鲜输入，历史回放使用固定原始源码，当前动态控件与 Host 生命周期另验，详见 [工程门禁](ENGINEERING.md)。本轮保留玩法、随机流、队列和输入所有权；源码、CI、官方导入、ready 与设备证据分别记录，源码回归不补齐平台验收。

## 2026-10-30 试玩美术与装配收尾

用户要求本轮停止底图优化并合入 develop；V13 实测后确认现有底图约 60 分、足够发版。现成官方图库图片按启程、选角、幕与 Boss 分开使用；不是运行时几何景片。自制插画和实验数据保留，默认开关关闭，仅显式启用后在胜利结算的“查看彩蛋”加载。肖像开启时启程页预加载选角，战斗原图保留，卡面默认图标。选角退出弹窗修复、正式装配批量写入及完整读回一起收尾。实际配置与验收边界见[美术接入](art/READY_ASSET_INTEGRATION.md)末节；V13 不能冒充最新 develop 组合的重建/实机证据，M3 与整套 UI 仍按原门禁验收。

> 2026-10-29 最新 Owner 指令：现有第一、二幕原版事件逐项补齐，不缩事件池、不漏事件。TASK-13.1.2 继续补齐抽取、实际玩法、奖励和退出链；候选/原型已完成不代表正式玩法已接通。此前 06:21「两份事件冻结表待批准」仅保留为历史，不再作为等待或缩池依据。禁止静默删池、缺项重抽或替代奖励掩盖未实现内容；自然通关与同候选实机证据未齐，M3 保持未完成。

## 2026-10-30 当前美术接入（未实机）

Owner最新要求包含仅有源图的全部职业卡。75张卡图已准备原生运行候选，背景、选角头像与战斗形象进入统一构建和实际模板绑定；详见[接入与验收边界](art/READY_ASSET_INTEGRATION.md)。72张新增转换保留低分辨率输入与降级记录，不称为逐卡精绘；本轮官方GIL、导入、真实ready与PC/安卓仍待验。下文历史占位/暂停范围不覆盖本条最新接入决定。

## 2026-10-29 首屏与主角视觉（未实机）

启动页、选角大小图和战斗胸像已接上可替换槽位，详见 [HERO-VISUAL-M3](backlog-details/HERO-VISUAL-M3.md)。正式插画仍由 Dot A/B 交付；当前图库编号是占位，不是验收通过。已取消的电影开场不再播放，确认角色后进入七天神像的高塔恩赐。商店旧路商人原有接线保留。没有官方导入，也没有本轮真机证据。

## 2026-10-29当前决定：比赛仅岩系旅行者，第一、第二幕

用户已明确确认“本次只开放旅行者，雷电留到下一版本”，覆盖10/28两职业公开决定；两幕上限继续覆盖10/26四幕必做决定。**M3＝仅岩系旅行者（Ironclad）第一幕与第二幕核心闭环验收；M4＝前两幕首局UI、输入、音画与性能**。显式full-source开发配置保留全部八种角色及冻结V4雷电（愿力、雷眼、一心），不删除既有实现或历史证据，不将未来雷电计入本次公开验收。先打磨首次游玩前10分钟，用户自述平均游玩不足10分钟不是已验证统计。第三幕、隐藏第四幕、三钥匙/真结局退出本次比赛与当前必做里程碑；已完成代码/证据保留，TASK-62/64转为To Do，仍未完成并保留未勾验收、作为Low未来候选，不另定截止日。当前数量以Backlog CLI为准，不因调整范围宣称M3完成。

账号不具备Lv.4是用户明确的当前硬约束。退出续玩、跨会话进度、持久胜场/历史解锁、跨局留卡及依赖这些能力的功能退出比赛；TASK-45保持Blocked/Low，TASK-53保持Blocked/Medium（既有PR306的能力核查状态；不列比赛关键路径），不要求升级账号、不添加服务器/外部存储/新后端绕过。**同局跨房、第一幕→第二幕的卡组/血量/金币/遗物/药水与随机流连续、内存快照和失败回滚、本局结果必须保留**，运行期实例历史不能误删。

本次最高优先级范围同步TASK-78已Done/Medium；TASK-77负责正式比赛流程在第二幕结束、不得进入第三/四幕，本地实现已合入，但平台和自然通关尚未验收。正式入口仍须由TASK-77完成验收；不能把旧四幕测试包当新的两幕比赛候选。M5仍为10/29同一前两幕候选冻结验收，M6仍为10/30人工发布投稿；源码、候选、导入、真实ready/实玩及UI验收继续分层报告。

本轮手机诊断与未完成要求统一承接[完整核查附件](backlog-details/MOBILE-QA-20261028.md)：输入可恢复、无效拖动可取消、正常奖励可领取优先，遗物/升级来源与关键中文信息继续逐项验收。附件保留7a87de3调查时的原始范围、队列和证据，当前比赛仅岩系旅行者两幕，现有冻结V4雷电转未来开发；附件中的四职业范围及TASK-30 High／TASK-16.1 Medium不是当前排期，当前任务分别为Medium／High。旧诊断脚本刻意证明当时缺陷，不作为新候选通过凭证；本次规格承接不表示手机、自然通关或恢复能力已通过。

以下按日期保留的四幕范围、旧计数、候选和CI记录属于历史；不改变原实现/验收事实，也不覆盖本节当前产品决定。

2026-10-28范围调整前接续快照：最新主线 `b7dffdeb` 已合入PR238/250/252/259/262及263/264回归，15项Quality和Licenses实际全绿。M3为 **32/46 Done，14项未完成**，继续按四职业与第一至隐藏第四幕验收；代码集成不等于完整内容或自然/平台通过。当前任务、剩余缺口和旧工作树处理以[M3最新状态](M3-STATUS-20261028.md)为准，下文“PR238冲突/PR262待合”等按日期保留为历史。本轮没有新GIL、导入或实机；旧c5测试包不含随后全部修复。 本次PR266进一步接续未合的蜥蜴尾巴/黑星及绿钥匙奖励计数修正；离线源码与受控证明不授予自然或平台验收。

2026-10-28范围调整前测试交付（保留历史，非当前比赛候选）：用户自行导入试玩，复制 Windows 路径 `F:\New folder\.artifacts\M3测试.gil`（另存 `M3四幕测试.gil`）。已更新为冻结 `c5e76880` 的 213 模块第四幕测试包，含 CursorArea 启动修复、第三幕事件/胜利历史、燃烧精英/绿钥匙、盾矛/心脏与确认真结局；SHA256 为 `73aa07cb4d203f8f0e916204da03b264e137fd195d0a46838c8b2878fb0b47e4`，5,591,840字节，不可变产物和独立读回证据在 `.artifacts/m3-test-20261028-c5e76880/`。213模块逐一同源匹配，3,672控件，原生静态零错误；原始 UI_MISMATCH 和 46 项仅省略 `text.autoSize=false` 的复核均保留。没有本包真实 ready、启动或自然通关证据，不能将“已生成”写成“已实机通过”。旧 `b12beab2` 实际启动失败及截图，以及后续替换包均保留。

PR259 已按精确头 `e4d60da7` 的 15 项完整 Quality、独立审查及实际 `verify:delivery` 门禁 squash 合入 `develop e0fad45c`。合后 push CI 已实际出现 `card_help_release` 与 `looter_potion_ui` 两个30秒单文件超时，不能称 `merged_passed`；原日志保留，正按原完整断言拆片。第四幕 PR262 当前提交完整CI仍在运行，独立审查捕获的原图元表校验与自动牌错误转向均已先红后绿修复。207源码模块组合静态、12项接线回归及后续受影响回归通过；受控历史/钥匙/攻击不当作自然通关。用户保留键鼠，本轮继续离线工作；M3仍未完成。下文旧PR238草稿/冲突等状态只代表当时历史。

2026-10-27 本轮最新：已重新确认并合入 develop `fa93ac9f`（含 PR246 插画制作基线、PR248 Ghosts、PR247 游戏内历史公告），复用 PR238 完整卡池/第三幕成果并解决冲突，PR238 已解决冲突，正在收口当前 SHA 完整 Quality 与独立审查后合并。并发切片、正式入口和明确未完成项见[本轮整合复核](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/STS1-PARITY-INTEGRATION-20261027.md)。用户已要求尽快合并，本轮停止新增内容，只修已确认错误和回归；不碰 master、不发布。本轮没有官方导入、GIL、键鼠操作或实机通过。以下按时间保留的旧候选、旧冲突与旧未接线状态均是当时记录。

2026-10-27历史关口（已被10/28前两幕决定覆盖）：**M3＝四职业及第一至隐藏第四幕内容齐备与通关验收；M4＝全职业与全章节正式作品品质；M5＝同一RC完整复验。** M0–M2已经验收的历史保持；下方按日期保留的“最早M1/仅第一幕”记录不再是当前范围。当前PR238仍草稿、冲突且未合并，库存恢复/道具来源两项合并后回归失败，具体证据与下一步见[本轮任务核对](backlog-details/BACKLOG-UPDATE-20261027.md)。本轮未新增GIL/导入/实机通过；High仅聚焦四项当前阻塞，不能把全部首发必做都排High。

2026-10-27 用户已授权推送并创建[PR238](https://github.com/CHNISam/Slay-the-Abyss/pull/238)，随后明确要求尽快集成。已停止扩项，将现有第二、三批集中为同一候选：四职业完整目录/药水、第三幕首批及Transient/Horde、Sensory/Tomb、Rod/Toxic Egg和必要共享结算修复。源码组合 `f46a33ab` 的data/UI/theme构建、内容校验、架构158模块/919边、静态104历史警告且零新增、RNG与native反伤两条实证回归均通过；来源账本46定义/45注册映射/1后备，原8项门禁通过。完整当前SHA CI仍待验，M3整体未完成。旧d8完整JS真实4失败及CI另一个60秒超时全部保留，已分别修复；没有以部分检查冒充整体验收。详细分段见[第三批组合记录](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/M3-THIRD-CONTENT-INTEGRATION-20261027.md)。没有新GIL、官方导入或本轮实机；无本轮键鼠窗口，不启动游戏输入。根与其它既有树保留。

本轮收口优先级：仅处理已识别的必要集成与门禁问题，推最终候选后依当前SHA的完整CI收口；不在已交付切片等待集成时继续开新内容。此次切片持续扩展、重复本地全检查导致用户等待过久；后续先形成可集成结果，再安排下一批，费用节省未知。

2026-10-26本轮M3独立任务并行：新增六事件事务、完整战士33药水源序、35普通无色+4SPECIAL依赖、三职业完整来源及第二幕19源编组，父线程接章节Host并修集成问题。详细切片、独立审查、33瓶全部渠道/78变体实际检查及剩余缺口见[M3本轮冲刺](M3-SPRINT-20261026.md)。组合完整Quality仍在收口；没有新GIL/导入/实机，M3未完成。根与旧脏树保留。

2026-10-26 Backlog全面复核纠正：TASK-15第一幕敌人、TASK-16完整75战士及12.4/16.2/17.2等已有开发不再挂未完成；结合PR193/196/206/213/216提交说明，本次追加收口18项，连同首次4项共22项。GUI读回M3为29/43 Done，剩14项，范围仍是四职业与四幕。TASK-16原AC5/6、15原AC4及四项构筑自然验收逐字交TASK-47保持未勾，完整自然/平台验收不减。全部未完成项的具体判断、现有测试及剩余实现见[全面复核](BACKLOG-AUDIT-20261026.md)；首次BACKLOG-RECONCILE为被覆盖的历史。此次未修改玩法、操作游戏或占用键鼠。

2026-10-26Windows运行40292214533最终JS为1470通过/1失败/零跳过：oracle生成器源码因autocrlf检出为CRLF，字节哈希与已锁定LF源不一致。新增.gitattributes仅固定tools/oracles/sts1_chapter_queues.py为LF；不更换向量或预期哈希。原失败日志保留，另以真实Git的autocrlf=true检出验证字节一致；日常完整Linux CI继续实际验证。

2026-10-26依用户已授权的Linux等价检验，日常Quality/check改用官方ubuntu-24.04，保留PR215的固定工具/Actions版本、精确SHA检出、有界下载和全部检查命令/断言/超时。5c3ed30的Linux1471项及工程/呈现已通过，Windows作业仍在JS阶段运行约15分钟，未判为代码失败；新提交会取消旧运行并保留记录。受信develop/master显式local-special的Windows平台诊断入口保留，不自动调用本机。Linux完整Lua与新SHA完整CI仍须实际通过才合并。

2026-10-26另一执行入口合入PR215（develop b78fb06），随后将上游完整合入PR213为979efef；本会话已只读核对并快进保留。官方runner现固定windows-2025/ubuntu-24.04，保留上游checkout与工具配置。旧6344ef0运行被新提交自动取消，不判为代码失败；Linux工程与呈现成功记录保留。检出回归改为精确选择installed-Git步骤并仅指纹锁定PowerShell正文，排除相邻YAML注释；正文语义逐项核对未改，负对照与未知语义拒绝继续保留。

2026-10-26用户明确要求合并develop，本会话开发/推送例外扩展至PR213集成；不借用其他claim、不修改全局paused。原始运行40290289305的ownership失败且check被跳过，保留真实记录。Quality/check改为认领失败时仍收集代码检查，ownership保持独立失败门禁；仅本轮已有用户例外允许在实际代码、呈现和工程检查通过后合并，不为后续会话豁免认领。

2026-10-26用户要求明确禁止别人未经授权商用，项目方保留商业化权利。新增根LICENSE（非商业源码许可）与README显著声明，package元数据指向LICENSE；适用于项目方有权许可的原创内容，第三方声明和既有有效授权保持有效。此许可属于源码可见、非OSI开源许可；不凭公开仓库推定商业授权。

2026-10-26用户已公开CHNISam/Slay-the-Abyss并指定GitHub官方免费runner；API核对visibility=public且当前连接有push权限。Quality/check由本机自托管切换标准windows-latest，其他作业保持ubuntu-latest，保留全部测试、版本、预算、ownership及收据；不操作本机runner服务。此配置随feat/m3-four-acts推送，不等于当前SHA远端CI已通过或M3完成。

2026-10-26用户随后明确“推送啊”，本轮授权扩展至必要提交与feat/m3-four-acts独立分支推送，继续沿用本轮执行权例外；不更改全局paused，不借用其他会话，不合并develop。Linux完整JS复验1471/1471通过、零跳过；M3整体仍未完成，已知内容/平台缺口与旧失败证据保留。

2026-10-26用户授权Linux等价检验与驾驭工程优化。本轮在既有独立树补ci-checkout-equivalent：Windows继续跑真实PowerShell正文，Linux用受检出正文指纹约束的真实离线Git行为检验。首次262501B/增量319B/旧流程262723B，3项通过；工作流变更未复核即失败，不跳过测试或改正式CI。复用TASK-60，M3内容与平台缺口不因此关闭。

2026-10-26 本轮用户明确第二、第三、隐藏第四幕纳入M3，并回复“全部允许，赶紧做”，授权本会话独立工作树离线开发/测试及Backlog更新暂免远端认领；不更改全局paused、不碰旧树、不提交推送合并、不占用键鼠。执行树/workspace/work/m3-four-acts，基线develop 45ba918（PR206已合入）。DRAFT-2/6已提升TASK-61/62；共享核心TASK-63、钥匙/终幕TASK-64均归M3。当前实际改动及缺口见docs/rules/CROSS_ACT.md；没有本轮导入、平台或完整章节实玩证据，M3保持未完成。

2026-10-26 按用户要求基于远端现有移植实现尽快合并：重新拉取确认develop最新2291de4，PR206复用该完整战士与四职业基础，并保留既有事件/库存/美术工具整合。后续扩写的完整职业牌、无色牌和Neow尚有全量验收缺口，完整保存在本地archive/source-port-expanded-20261026（9af01bacfe1e0954246f35c03395b14003a10646）及本树build/source-port-expanded-20261026.bundle，原工作和失败证据未删除。本次合并不包含该未完扩展，不勾选完整300牌、Neow或平台验收。当前SHA CI与实际合并结果以PR206为准。

2026-10-25统一集成：复用[PR206](https://github.com/CHNISam/Slay-the-Abyss/pull/206)整合事件/库存、PR208的41档美术样板、PR202研究、工程门禁及独立颜色/药水回归。正式source formation、完整75卡、初代PC A0和美术方向保留；原53 UI用例及72转换槽仅分片，已补跨会话交接与到期保护。源码取舍、固定来源、7份脏树和stash的保全/清理规则见[统一收口](INTEGRATION-CLOSEOUT-20261025.md)。当前HEAD完整CI、实际合并和归档清理以PR及本机收口记录为准；以下为各轮历史快照。本轮没有官方导入、实机或发布，旧162dcfb候选不认证新组合。

四职业整合收口：保留生产75战士和显式实验66/61/56/55，完整本地check退出0（JS1368/Lua345/Python22，714输入hash未变）。交接入口 [四职业卡牌整合](CLASS_CARD_HANDOFF.md)，未接模块已归档docs/drafts/class-final；四职业完整300及实机验收仍未勾选。

2026-10-25 M3真实提交抓到TASK-55 hook环境缺陷：继承的GIT_INDEX_FILE使跨树来源核对误读当前暂存区，六源完整快照实际未变。修复只净化来源Git子进程的本地上下文，保留父进程与远端认证；真实hook提交/来源不变及真漂移、错session拒绝回归已通过。当前SHA完整CI及合入仍须核对。M3暂存成果保留在m3-serial-integration，最终阶段未推进；旧树只读不清理，离线候选仅写独立产物。证据见[evidence/task-claim-validation-20261025.json](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/task-claim-validation-20261025.json)。

2026-10-25 M3迁移修复：TASK-55补充只读 `migration-snapshot`、bootstrap CAS `migration-reconcile` 与指定主线程的分阶段 `adopt --group --stage`。旧 TASK-0/粗范围记录完整保留；同组只读源、真实执行目标及外部持有者分别核验，文件范围精确枚举，外部交接指纹持续复查。六个M3源树、warrior75和根在途修改均未清理或改写。协议合入不等于业务已迁移，后续仍须实际持有者确认并串行交接；paused与组外未知保持原状。用法与审计见[执行权指南](REMOTE_TASK_CLAIMS.md#task-0-与粗范围的受控迁移)，真实Git回归及当前SHA CI证据见[验证记录](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/task-claim-validation-20261025.json)。

2026-10-25 PR196单次认领例外：用户明确授权本PR整轮收口，包括同步develop、解决HANDOFF冲突、必要提交推送，并仅对旧分支未迁移导致的ownership检查失败例外合并。游戏规则、构建及呈现检查仍须在最终SHA通过；不改全仓配置、其他工作树或认领记录，不伪造ownership成功。该例外不改变后续任务的远端执行权协议。完整75张严格验收及集成后的平台缺口继续保留。

2026-10-25完整奖励收口：旧27奖励/七张blocked假设已撤销，数值oracle只记录formerlyDisabled历史名称。原92组数值与渠道回归保留；奖励改为完整72非基础显式目标和固定真实战斗轨迹，含16稀有的合法第二次奖励，逐卡确认公开领奖、拒绝重复领取及下一战同UID。另核3基础初始/营地/下战事务，合计75。无生产规则变更，无降池/重抽/改血或RNG注入。固定来源75份摘要和逐卡结果见docs/evidence/warrior75/reward-acquisition.json；最终当前SHA完整CI与集成后平台验收仍分别待定。

2026-10-25 PR196合并前收口：用户已授权全部修改复审后合入develop，并明确纯名称变更通过编码、本地回归和构建即可，无需再操作客户端。已整合develop3ed8bf4的药水、活墙、唯一cardRng与拖牌保护，另修复活墙重复升级Searing Blow次数。9a4cf64完整CI的JS1339项为1220通过/119跳过/0失败，呈现22项通过；Lua完整229文件暴露六份30秒超时、药水奖励原子性两条旧随机流断言及旧奖励矩阵误禁已实现卡的一处断言（后者初次漏读，现已纠正）。后者更新为奖励恰好消费一次连续cardRng并核对稀有度偏移，回滚断言保留；前者按原用例/种子拆分，不提高单文件时限、不删断言，覆盖50奖励诊断、40节点界面、31坐标边界、160卡面版本、128Boss种子和1680菌兽路径。分批凭据见[evidence/warrior75/ci-fixture-partitions.json](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/warrior75/ci-fixture-partitions.json)。最终提交仍须完整CI全绿才合并；父任务严格75张验收和集成后的平台验收继续保持未完成。

2026-10-25 名称回归修正：用户确认世界观命名应保留，禁止把规则对应误解成英文显示名。已恢复develop9ae1aec的40个呈现名，包括“普通攻击”“星陨剑”“岩潮叠嶂”“永世的磐岩”，新增38张补齐同风格中文；原版对应通过稳定ID/`sts_name`保存。数据除name外逐字段摘要不变。17条名称/诅咒契约、160卡面版本、40节点UI、真实消耗选牌及状态牌界面和呈现Python回归通过；15个能力状态标签同时按中文统一；新正式候选ed7a437（hash720c44dd4e56ee3fadb2b66fdea6ef166c6f2ac83a1446d8ba71e9627a7bcf44）60/60源码匹配，0错误35警告，无自动驾驶。导入/实机须单独验收，不能用旧英文截图认证中文。用户当前自行游玩，停止客户端操作，继续离线工作。见[名称修正记录](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/warrior75/display-names-restored.json)。

2026-10-25 最新75卡冻结源为`5ceef2c`：完整十组本地通过（150版本/49边界/75渠道），60模块候选审计通过，正式hash`416a0d2f374a3347e98ebc74e2c25bef923498e9c12ae75d796f218d539b8a76`。用户确认现在可继续实测后，诊断候选新导入官方1864，试玩前62/62脚本独立匹配，原生9/9通过，415条新打印无截断、无脚本故障；150版本、49交互、75渠道事务及实际点击的奖励、Searing21→27/+3、Pact消耗Sentinel+、Dual Wield+复制修改后的Rampage+均通过，见[当前原生证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/warrior75/probe-5ceef2c.json)。测试库存/导航/资金明确标记，不能冒充自然获取。当前正常规则副本已另导入1865，待源码门禁后完整试玩。以下098正常胜利记录只认证旧源。完整UI、逐卡自然覆盖及全原池依赖仍缺；[四层状态](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/warrior75/validation-5ceef2c.json)和[75行矩阵](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/TASK-16-warrior75-matrix.md)为准，所有严格AC仍未勾，Draft PR196保持未合并。

2026-10-25 完整75卡候选：用户否决30张缩减，TASK-16/16.1/47按75张正式验收，保持In Progress。运行源`0982b39`已整合develop`9ae1aec`；完整Quality40138123646在3c262e95通过。原生定向9/9：150基本/升级、42交互、75条公开获取→营地升级→下战事务；新150项牌堆去向断言本地通过，原生补跑6/6通过（同源新官方1863，75渠道重跑通过）。正常规则同源副本试玩前62/62读回，第三轮`cf2e0f9e`走完17层含Boss宝箱，20/80生命、235金、19牌、9胜，364条命令全成功、8/8预期、无脚本错误且实际官方胜利画面已核对；前两轮第6层/16层战败原样保留。候选正式hash`bdc61889051951e761e365209a6dcb19248ba70467a4b24eebfaa199ffbac3f2`，60模块/2824控件/0错误35警告；测试包装的实际hash与脚本读回各自留档，不把测试库存或控制器输入当物理触摸。75张依据/实现/测试/实机矩阵见[逐卡账本](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/TASK-16-warrior75-matrix.md)，正常胜利见[本轮证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/warrior75/autoplay-86c665a-victory.json)。全部严格AC仍未勾：逐卡自然记录、完整原池依赖和整体UI门禁未齐，verify:ui为6屏partial/5屏pending；Draft PR196未合并。不将75张定义或一次正常通关当全部最终验收。

2026-10-25 P0协作入口：TASK-55已实现[远端任务执行权](REMOTE_TASK_CLAIMS.md)，协调分支为`coord/task-claims`，集成质量证据以本任务PR当前SHA为准。本地、远端和子执行器统一claim/adopt → check → 独立worktree → run/renew → Git门禁 → integrate → release。新工作Assignee仍为Furinya，Executor独立记录。旧在途任务、工作树及未提交修改全部保留；[迁移快照](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/task-claim-migration-20261025.json)标记未知，不能凭干净树推断旧会话停止。远端迁移保持paused，未核实旧会话/其他机器之前禁止批量新领取；先按协议有证据地adopt。工程修复不改变M3内容范围或游戏行为，交付后回M3主线。

2026-10-25 M3新增清除诅咒祭坛：正式full目录映射、永久牌组资格、净化/离开事务和原生结果页已接，冻结源码0b8d325；核心7/UI3/未知事件13/清单Node13通过。新候选62模块源码读回匹配（61份逐字节相同，新增fountain有CRLF/LF差异），原候选未改，0error33warning。默认七事件池保持原状，完整池切换与其他诅咒移除钩子仍缺；未官方导入、未同候选实机，父任务/M3未验收。[完整切片](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/TASK-13.1.2-fountain.md)。子代理遇平台限额后Codex接管，独立来源复核完成，最终独立代码复审中断，不冒称完成。

2026-10-25资料包代际冲突已由用户澄清：先完成一代，二代以后在一代工程基础上扩展。当前主线仍M3、一代PC A0单人Ironclad第一幕完整首发涉及内容池；不再以代际待定阻塞一代工作，不以旧30张作完整验收。资料包药水事务切片及候选分层证据见[本轮记录](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/M3-PACK-POTION-20261025.md)，官方导入与同候选实机仍未验证。

2026-10-25 当前主关口为M3。PR193已在当前提交完整CI通过后合入develop（`9ae1aec`）；57模块普通候选已官方导入并取得本轮ready和首战记录，尚无该候选胜利领奖回图证据。后续PR197集中唯一卡牌随机状态、五瓶暂缓获取药水的效果、Living Wall独立处理及失败原子性；该批未生成新候选或实机验收，集成状态以[PR197](https://github.com/CHNISam/Slay-the-Abyss/pull/197)为准。用户已批准补齐原版完整首发内容池和第一幕25事件，父任务及M3仍未验收。另一会话的warrior75工作树、根目录未提交内容和后续两份药水切片须保留，不覆盖或混作本批成果。

2026-10-25 PR193已合入develop `9ae1aec`：准确e443头的check/presentation全绿后squash，18个已交付工作树/17分支已在历史bundle和逐文件hash证据备份后清理。新同源正常9ae候选已导入官方1854，57模块正式sourceguard通过，新41号日志有ready、clock新种子与首战；奖励闭环尚未取证，第二轮被另一实际running的warrior75试玩阻止，未抢占。见[有限实机证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-core-live-smoke-20261025.json)。旧6fa/e443不冒充当前9ae。本批后续在独立分支组合持久cardRng所有权/偏移核心、五瓶基础药水与活墙显式入口；完整概率池及永久钩子仍待齐，不宣称M3完成。unknown_events原30s超时已定位第5组220seed重复全图构建，220原布局/固定拓扑逐seed观测一致后保留全部覆盖，整文件14组在27601ms通过；没有放宽预算。项目既有live-session新增playtest-input绑定实际运行，置前前/输入前两次核状态，阻止自动退出后的旧坐标输入，28项mock RPC用例通过；下次试玩按技能用该入口，不再重拼旧bridge。

2026-10-25 集成优先：本轮已完成的奖励列表、完整地图/遭遇、正式洗牌和金币及三类完整原池目录统一在PR193，不再向该PR追加新功能。同步develop的药水目标确认/状态说明后，两处测试冲突已保留双方行为并独立复审；最终当前SHA的Quality全绿后立即squash合入develop并清理已交付树。完整原池的生产效果与25事件仍须后续实现，M3未完成。冻结6fa23b1候选已导入官方1073741850且56模块源码匹配，但没有新ready/UI实测，也不认证随后合入的药水确认改动。全量检查与本机自托管CI串行；原失败、取消和未运行记录须保留，不能靠放宽超时消除资源争用。

2026-10-25 用户已明确批准补齐首发涉及的完整原版内容池并保持概率，不接受30牌/13遗物/6可获药水的受限池概率差异。SCOPE与TASK47/16/14.1已更新；卡牌、遗物、药水三个域在独立树核完整源目录/原始顺序/消费及机制依赖。现机器清单只认证已实现生产基线，不能宣称全池齐备或M3完成。岩元素荧仍是唯一首发可选职业，合法跨色等依赖不能因此静默删池。

2026-10-25 奖励页按用户实机反馈重做为原版列表→独立选牌→列表，新增23状态可读性守卫和官方外部Lua源码核验。冻结e2eefaa副本独立读回通过，尚未新导入或实机；其后集成特性分支已接完整地图、17源名遭遇及按层HP/AI/misc/洗牌流，旧同层检查点复活队首漏洞经独立复审修正，尚未合入develop或整体验收。旧奖励夹具与诊断显式金币领取已迁移；完整组合检查、正式清单同步和新副本仍在进行。根因、历史候选hash和分层边界见[本轮奖励记录](M3-REWARDS-20261025.md)、[正式遭遇](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/TASK-12.4-encounter-runtime.md)与[正式洗牌](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/reviews/TASK-16.1-room-shuffle.md)。

2026-10-24 M3首批并行推进：首发逐项清单和机器门禁已建立；Guardian死亡队列、末张移除/空牌组、药水丢弃替换已补源码和本地回归；30卡固定来源已核对，完整地图隔离候选12/12匹配。**生产地图未接新候选，遭遇编组、卡牌顺序、经济/随机流及逐项自然平台证据仍缺，M3未验收。** 完整分层证据、当前SHA CI纪律和下一步见[M3冲刺](M3-SPRINT-20261024.md)、[首发清单](LAUNCH_CONTENT.md)。根独立UI改动未覆盖，本轮没有新副本/导入/实机。

2026-10-24 M2收口：用户明确重开和重新挑战早已实测，结合既有正常17层通关、正式失败与退出记录及本轮60组Lua/3项布局回归，六项任务全部Done，里程碑m-3已通过CLI归档。未发现阻断M2的实质问题。人工确认与各冻结候选的自动证据分别保留，见[M2验收](M2-CLOSEOUT-20261024.md)。下一主关口为M3首发内容齐备；手机实测、完整UI品质和同一RC最终回归仍在M4/M5。以下较早的“M2待重开验收”记录仅为当时状态。

2026-10-24 M2冲刺：已由用户授权并行，PR170接通Boss16奖励→真实地图宝箱17→合法Boss遗物/跳过→正式胜利，补正常战后药水来源，复用已合商店PR163。冻结源522e547已有正常数值原生17层胜利及官方胜利页，4032条本轮新日志完整核对；最终34生命/131金币/17牌/3遗物/8胜。原runner未真正退出造成延迟落盘，工具确认离开后新25号日志保存，原状态不改写。证据和新UI组合边界见[M2冲刺](M2-SPRINT-20261024.md)。失败、游戏内重开、官方重新挑战及物理退出仍缺，M2未整体Done；最早未完成主关口为M2。根在途奖励界面改动未覆盖。

2026-10-24首发交付审计：TASK-49补齐正式装配、导入及实机责任，见[交付闭环](DELIVERY-CLOSEOUT.md)与[逐任务快照](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/delivery-task-audit-20261024.json)。25负责正式卡面/肖像/共享资产装配，25.2单样本、10.1.2实际容量；2.1导入景片交4.2验显示；34负责正式开启BGM候选；29/29.1负责真实演出与音效证据。2D背景方案单列待审，不把3D景片当插画。10.5.1已归M1并复用PR165同源真实详情截图收口，现M1为14/14 Done；M1归档保留、主冲刺转M2。15.14/15.15按PR164最新Done保留。运行 `npm run verify:backlog` 检查首发排期/责任，不能代替平台实机。本轮星陨剑尝试在前台切换前失败，无截图/日志；最终BGM候选已从包含PR165短按修复的3bd3afa完整源重建，40模块/UI/双true参数/图身份独立读回通过，路径和hash见[平台记录](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/delivery-platform-20261024.json)。仍未官方导入/试听，不当当前RC；源码或资产推进后须重新统一构建。

2026-10-24集中收口：M1的13项必要任务已全部Done，milestone m-2已通过CLI归档；最终集成与清理见本轮PR。TASK-2按用户本轮确认完成，TASK-3/3.2保留5165a78真实战斗领奖回图证据。官方1841/01dd副本的660秒实机取得837条新日志及独立截图复核，九状态、确定数值、意图说明和原格挡徽标问题完成验收。用户明确正常飞牌短暂遮盖不视作bug，不得扩成M1阻塞；额外层级优化已撤出，保留恢复历史，不再补跑1842。M1证据固定源c0f2076；随后develop已并行合入PR164酸液分裂和PR166背景登记，本轮已同步最新，但不把旧截图当作这些后续更改的实测。物理手机、整体UI品质和第一幕完整通关仍按后续关口处理。根旧改动及57条历史分支已归档核验后清理，独立工程与在途商店保留。详见[M1集中收口](M1-CLOSEOUT-20261024.md)。

任务首页使用日常中文，技术要求和旧记录查docs/backlog-details/；M0已归档。

2026-10-24路线图已重构：当前排期以[MILESTONES.md](MILESTONES.md)为准，历史交接中的M3通关/M4候选/M5投稿编号仅作历史。现在M2通关、M3首发内容齐备、M4正式品质、M5 RC冻结、M6人工投稿；最早未完成仍为M1。TASK-17/17.3负责M2闭环与实机，17.2负责M3 Boss规则，12.5负责严格节点平台验收。

2026-10-24路线图已重构：当前排期以[MILESTONES.md](MILESTONES.md)为准，历史交接中的M3通关/M4候选/M5投稿编号仅作历史。现在M2通关、M3首发内容齐备、M4正式品质、M5 RC冻结、M6人工投稿；最早未完成仍为M1。TASK-17/17.3负责M2闭环与实机，17.2负责M3 Boss规则，12.5负责严格节点平台验收。

2026-10-24 用户确认游戏正式更名为 **《杀戮原塔2》**。当前源码菜单/战斗标题、界面原型与发布文案采用新名；历史存档名称、截图及证据保留原样。此次更名尚未重新构建候选、官方导入或实机验证。玩法对标和首发范围仍按 SCOPE.md。

2026-10-24未知事件P0：TASK-13.1.1按用户批准交付六事件受限池与真实问号四类路由，范围、耗尽限制、来源和剩余P0 TASK-13.1.2见 [UNKNOWN_EVENTS_P0.md](UNKNOWN_EVENTS_P0.md)。不再以固定Purifier作为当前正常入口；本切片不关闭M1或TASK-12.3实机门禁，最终源码/候选证据以该专项记录和PR为准。

该切片已同步develop的PR121/122/124，游戏冻结源ba1c2fa、验证头02fa504（仅复用PR125的测试断言修复），新副本在根`.artifacts/unknown-events-p0-ba1c2fa/abyss-unknown-events-ba1c2fa.gil`。独立读回35模块/1695控件/max51/22节点完整结算载荷，静态0error16warning；组合完整check通过（JS637pass118skip、Lua92文件、Python16pass1skip）。旧96b80a7仅为首次切片历史。新副本未官方导入或实机；下文M1真实记录属于它自己的5165a78候选，不能混用。最终合并状态见PR123。
**2026-10-24当前实机结果**：固定源5165a78（PR109合入develop95ce2bd）的统一候选已官方导入为测试存档1073741838，真实完成一场战斗、胜利奖励选牌回图及商店/牌库访问。TASK3.2导入切片Done；TASK3三项最小实战AC有16图/64条新打印独立复核，仍等待九状态等必要关口。短run8f623503确认菜单取消及主动结束进入官方结算；900秒run9bb0abe3的到时中断不作退出成功证据。[当前完整报告](M1-LIVE-ACCEPTANCE.md)、[结构化证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m1-live-5165a78.json)。

当前文件为根`.artifacts/m1-handoff-5165a78/abyss-m1-5165a78.gil`，SHA256 `8ff910c6772c729cf86cf26dd9d48f73c2de4ccffdf5fbc1b0029d9286f54288`。32内嵌/32外部Lua、1695控件和场景配置已官方读回匹配；官方重序列化的全图payload未认证。真实复苏、完整九状态、手机触控及正式UI总门禁仍缺，M1未整体完成。原神/沙箱为管理员权限，测试宿主必须同级；本轮已实证普通权限inputSent无页面变化、同级权限同Q操作成功。勿再反复让用户置前替代权限核对。

以下为保留的历史交接，不代表当前候选仍未导入：

> 2026-10-23 分支整合：PR109汇总规则、M1退出/构建、节点触摸、格挡动画、地图可读性与规则文档（来源PR51/116/118/119/120）。下列614、b76等文件均为各自冻结源的历史候选；最终组合尚未重新构建、官方导入或实机验收，不应将旧副本当作本次合并后的游戏。

2026-10-23 M1并行收口的新证据见 [M1-CLOSEOUT.md](M1-CLOSEOUT.md)：演出异常恢复TASK29.2、药水TASK41、回合/跳过奖励动作TASK43三项离线任务已独立复核Done。统一候选固定源b76b6cc（PR114分页/任务编号+PR118节点归属+主动退出），交付在根`.artifacts/m1-handoff-b76b6cc/`；30模块逐byte同源、1664控件、22节点完整载荷及23项场景/清单断言通过，0静态error/17既有warning。跨退出层误购已先红后绿修正，失败候选保留。614本轮日志已归档（345打印、4胜1败），旧文“缺新日志”只属历史。新候选未官方导入/实机/UI门禁；九状态、正确场景配置及同候选完整动作取证仍缺，M1不整体关闭。

历史候选记录（不代表本次组合候选）：

**用户最新要求：2026-10-23已可登录原神测试，停止扩张任务，收敛并交接。** 当前测试入口见[PLAYTEST_HANDOFF](PLAYTEST_HANDOFF.md)：根`.artifacts/handoff-20261023-61425e4/abyss-playtest-61425e4.gil`，固定源61425e4。完整检查JS595pass/116skip、全部Lua、Python16pass/1skip；32模块逐byte/1590树/max50/22节点结算图与完整载荷核对通过，static0error17warning，未官方导入/实机。原地图交叉修复1cf与拓扑候选1365只冻结交接，未加入此副本；SpikeM/Slimed未实施，不继续扩展。

第二批[PR102](https://github.com/CHNISam/Slay-the-Abyss/pull/102)已在head`0c3fd84`的两个[Quality作业](https://github.com/CHNISam/Slay-the-Abyss/actions/runs/39932782189)成功后squash合入`6014746`。合并时同时保留独立PR101的五份真实出牌/合法路线诊断文件；`src/data/scripts`与PR102 head已核对相同。后续离线集成在`.worktrees/continued-status`，不覆盖根旧develop。PR102及其三个已合源分支的干净工作树已清理，完整Git bundle和最终本地/构建日志先归档至根`.artifacts/continued-pr102-source-history`；含未提交证据的旧BGM树继续保留。

最新第二批普通副本固定源`11b901f`，已含Acid/Spike小软泥、Fat/Sneaky抽样及反伤致死后已排队选招/减益修正；[证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/offline-candidate-11b901f.json)。30模块逐byte同源，1590树控件/max50、六列模板、22节点启用结算图，BGM双参数false，静态0error/17warning。真实构建先抓到普通manifest漏注册BGM参数，已修并新目录重建，失败保留。完整规则源`d3e9d76`全量check exit0（JS643/528pass115skip、全部Lua、Python15pass1skip），参数/审计增量专项15过；最终head CI另见PR。Dazed/Sentry/Artifact在下一批，未计入此副本；未导入/开游戏/试听，严格关口仍未完成。下文139/cf候选作为历史证据保留，均不含第二批修正。

本轮继续离线推进：PR99（`1182814`）与PR100（`14979df`）均在各自当前head的两个Quality作业全绿后squash合入develop。PR100包含固定第9行地图宝箱、Nob/Blue Slaver A0选招、Weak/Frail/Vulnerable共享轮末及六件开战遗物顺序；各项严格/平台AC仍未勾。地图golden仍FAIL 0/12，原版RNG/拓扑/完整队列与Boss17宝箱事务继续保留，不能把已修某个缺口写成整项一致。

最新规则副本源`139de94`，28模块、1590树节点/max50、六列牌库及22节点启用结算图；[证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/offline-candidate-139de94.json)。另有显式开启BGM的试听副本源`cf6969e`（与合入`14979df`源码树相同）：29模块、22+83节点两图启用，参数实为true；[证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/offline-bgm-candidate-cf6969e.json)。两者真实MCP静态均0错误/17警告，独立读回匹配固定源，输入底图hash不变。路径/hash及分层状态见[P0-SMOKE](P0-SMOKE.md)。未开原神、未官方导入/实机/试听；普通构建仍默认关闭BGM。下一批Acid S、浮点包装候选和后续队列修正仍在独立分支，不计入这两个副本。

上一批源`085f499`的首次点牌修复与26模块副本保留为历史证据，见[P0-SMOKE](P0-SMOKE.md)和[历史证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/offline-candidate-085f499.json)。宿主15+6共21组与默认15秒预算保持；根旧develop及原有未提交内容不覆盖。

本批离线交付补充：PR66已关闭TASK3.1构建切片；PR69守护者排队转形、PR73祈火徒仪式、PR71原生只读牌库均已合入develop，PR67保护原本正确的IronWave顺序。最新整批副本的实际构建源为PR78固定提交022f22c，含24模块/1220控件/六列牌库模板/22节点结算图，静态0错误；文件与hash见[P0-SMOKE.md](P0-SMOKE.md)和[结构化证据](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/offline-candidate-022f22c.json)。源SHA与squash合入SHA分别保留，不冒充官方导入或实机通过。后续继续从最新origin/develop领取可离线任务，不在根旧工作树覆盖他人改动。

更新：2026-10-23。最新状态与逐关口验收标准见 [MILESTONES.md](MILESTONES.md)。这是当前交接，早期快照已被本轮审计取代；历史可从 Git 查阅。

- **M0已完成**（TASK-1/7/22全部Done）。仅初步定位发布入口；正式表单/赛事资格在M5 TASK-18/19，投稿在M6 TASK-6。
- **M1实机关口仍未完成；离线开发继续并行。** 用户2026-10-23明确暂不开原神，并要求已复审、当前SHA Quality全绿的可合并代码直接合入develop，然后继续领取下一批Backlog，不把全部离线开发挂在Draft等待实机。实机/原版一致性AC按证据独立保留，不因合并代码自动完成；发布仍由人执行。
- 当前最高优先级为 P0 真实主流程回归，复用 TASK-3/5/17。完整UI的60直接子控件限制、Color初始化和SetImage参数错误均已修复；v4已实机到15层Boss失败并重开，v5生命/意图修复、v6失败正式结算已实机确认。不要按早期失败快照重复排查已解决问题，也不要将CI当实机。
- 尚缺 Boss 胜利及胜利正式结算、本轮新客户端日志、九状态及跨层资源逐项实机账本。TASK-2配置核验和其他未完成关口保留；完整记录见 [P0-SMOKE.md](P0-SMOKE.md)，早期平台记录保留为历史证据。
- M2本地地图/七节点/库存TASK-12/13/14已Done，平台部分在TASK-12.3。M1关闭之后才转M2主冲刺；不依赖Lv4退出续玩。
- PR37已合并b1018b1：本地支持30张基本/升级牌（3基础+27奖励/商店），93组全池行为回归；原版逐项来源/算法与30牌平台验收未完成。PR57结算用时/胜场、PR60原生拖牌接线也已合并；拖放鼠标/手机及Boss胜利正式结算仍待实机。37条JSON不等于37张可玩。
- M4集中美术UI、音画和多设备；M5集中同一RC完整复验、实际表单与物料；M6负责成功投稿和版本归档。TASK-21投稿后研究及TASK-26跨区发行不阻塞首投。
- 已批准美术依据仍是PR19 / 91ae349，读docs/design/UI_DESIGN.md并复用共享ui_theme。必要平台差异需留证据，C档点选保留。
- 用户确认奇匠Lv2、实名认证/收益已开通。等级达标不等于文字已经实测。原神/沙箱/MCP路径以 [TOOLCHAIN.md](TOOLCHAIN.md) 为准；先读workflow/platform-rules，live write保持0，发布由人完成。
- 持续离线冲刺在`.worktrees/active-sprint`/`feat/active-offline-sprint`及各任务独立worktree；根develop较旧且有未提交任务、vendor及其他worktree，全部保留，不在根目录直接pull覆盖。开始新任务先fetch并从最新origin/develop隔离，不凭旧交接快照重复实现。
- 合并规则：PR当前SHA的Quality各项全绿后squash进develop。用户不要求分支保护，不将其作为未完成项。

## P0 实机冒烟进展

集成工作树 `.worktrees/p0-integration`，分支 `feat/p0-integration-smoke`。沿用 TASK-3、TASK-5、TASK-17；详情及证据见 `docs/P0-SMOKE.md`。v4 实际完成地图、战斗、奖励、商店离开，抵达第15层 Boss 后失败，重新启程正常。v5 用户已确认生命数字、意图及受伤更新正常。商店新版仍待实机验收。

第六版测试副本 `.artifacts/p0/abyss-p0-v6.gil` 已生成（产物位于仓库根目录），正式结算节点图已编译并写入；用户截图已确认失败后进入平台官方结算。Boss 胜利、完整资源账本及本轮新客户端日志仍缺证据；不能宣称完整通关通过。不要再要求用户手动反复勾选日志。保持 live write=0，不改正式存档、不发布。

早期里程碑审计的本地检查与CI记录仍见MILESTONES.md；P0合并后的最终检查以本PR当前SHA的Quality为准，当前实时状态以Backlog CLI与GitHub为准。

上手：先读AGENTS.md、SCOPE.md、TOOLCHAIN.md及MILESTONES.md，运行backlog instructions overview，再查任务。Backlog变更必须用CLI，不直接编辑其Markdown。

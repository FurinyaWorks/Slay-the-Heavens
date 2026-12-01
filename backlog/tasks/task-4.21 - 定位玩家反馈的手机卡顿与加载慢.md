---
id: TASK-4.21
title: 定位玩家反馈的手机卡顿与加载慢
status: In Progress
assignee:
  - Furinya
created_date: '2026-10-31T23:38:00Z'
updated_date: '2026-11-30 05:48'
labels:
  - 待验
  - delivery-verify
  - P0
  - v2.1.2
milestone: m-8
dependencies: []
references:
  - docs/backlog-details/TASK-4.21.md
  - docs/evidence/mobile-readability-20261101/
  - docs/evidence/m4-deck-controller-lifecycle-20261102/
  - docs/plans/2026-11-03-m9-engineering-foundation.md
  - docs/plans/2026-11-22-map-room-entry.md
  - docs/adr/0003-keyboard-and-touch-only.md
  - 'https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1169'
  - 'https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1178'
  - >-
    https://github.com/FurinyaWorks/Slay-the-Heavens/blob/a6fa48ee1d802ba8f06bae21280725a357e34b50/docs/audits/v2.1.2/2026-11-29-convergence-checkpoint/README.md
  - >-
    https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/tree/8779a75761b8131f4e2b9077dc0b9854d93dfe2f/backlog/tasks
parent_task_id: TASK-4
priority: medium
type: bug
ordinal: 136000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
同一批玩家反馈还包含很卡，具体阶段未知；加载慢和低配置均为待验证猜测。独立排查逐帧重复写入、切页重建与加载路径，优先保留可重复证据，不更换已延期优化的背景。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 分别记录启动加载、静止帧、战斗与切页路径的已证实事实和未知项，不将mock耗时或配置猜测当真机根因。
- [x] #2 对已证实的冗余原生写入作最小修复，保持滚动、状态更新、生命周期与失败恢复正确，并有前后调用计数回归。
- [ ] #3 同候选手机记录设备、启动和交互耗时，区分冷载、持续卡顿及累积实例；未实测不宣称手机性能已修好。
- [x] #4 同战斗覆盖页暂停不重复创建销毁怪物容器，默认卸载、战斗更换和失败清理保持正确，离线计数和状态回归可重放。
- [ ] #5 2026-11-15两轮性能事实必须区分：28分钟录音手机持续发热但用户明确“不卡”，60分钟录音出牌卡顿、远虑选牌反复加载且可能造成误出牌；记录各自候选、设备、电量、亮度/热状态、连续操作时序，不能合并成‘一直卡’。
- [ ] #6 以输入到反馈、卡牌误出风险与持续战斗流畅度为主指标；排查重复原生创建/同值写入/生命周期/内存及真正计算耗时，记录手机与原神宿主对照、低端机风险；模拟器、离线延迟和温升不自动等同设备FPS/代码根因。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 独立计数地图和战斗静止帧及覆盖页切换。2. 有证据后只消除同值重复原生写入，不动背景算法或提高门槛。3. 验证状态变化、回页和新对象仍更新，独立审查并与字体修复一起交付。4. 实机性能结论保持待验。

2026-11-01 M4独立切片：基于4f42212重新计数覆盖页往返。显式区分同战斗覆盖暂停与默认卸载，仅保留暂停actor容器，隐藏并停止输入/动画；粒子输出仍释放。换战斗、死亡、结算、禁用及失败恢复保持原清理合同。新增真实Host负控、10轮创建销毁计数、run/RNG/旧输入与重复恢复回归；设备性能不作结论。

2026-11-02 非视觉性能小切片：先在真实Host和奖励布局模块计数复现隐藏/稳定奖励区重复尺寸提交；仅为六处SetSizeDelta添加成功写入缓存，按原生对象和控制器所有权隔离，写前撤销旧值，false/throw后重试，失效对象仍走原生检查。覆盖普通与expanded切换、换对象与换owner，保持位置、可见性、布局、动效、按钮和run/RNG不变；保留负控及计数，独立复审后交付，实体手机性能AC仍未验。

2026-11-02 fresh单槽药水查询：拒绝跨hover和跨native渲染间隔复用frame缓存，不引全模型revision改造；将原药水row构造抽为共用helper，完整potionView保持原槽序与候选规则，仅popup每次open/render/act改为fresh单槽查询，实际使用前完整重验不变。覆盖全药水parity、非法/空/第五槽、后续合法目标、busy、原地状态改变、真实Host重入与使用；按465合入后的最新develop组合TASK81输入路径切片，保留全部历史证据和未验实机AC。

2026-11-02 牌库注册生命周期小切片：先用真实 DeckUI/Controller 与原生 Grid 销毁语义复现记录累积；只对确认销毁的牌面保存 hit 并调用现有 Controller.unbind，覆盖关闭后的及时释放及存活复用。新增重复开关、翻页/过滤/排序、刷新销毁/回收、原生失效、键鼠/手柄和旧回调回归；先红后绿、定向检查及独审，不改设计/Controller 架构，不推断手机性能，AC3 保持未验。

地图顶栏卡组延迟切片由本轮明确指定回移 release/v2.0.0。用正式资源 Host 复现地图重复重绘与卡组网格首开重复绘制，保留真实可见槽就绪和输入门禁，验证关闭后地图与滚动恢复。设备延迟继续待验。

战斗牌堆反馈切片：从 develop 469e8024 和 Fork A 的 fix/combat-pile-opening 接续。优化抽牌、弃牌、消耗堆首开和重开，保留完整卡面、实时说明与输入门禁。用正式布局定向回归和同源牌堆基准验证；实机待验。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-01 已证实并修复地图重复尺寸与意图图文写入；db4014c5独审PASS并整合04e3a75e。300次离线更新地图15000→1200次尺寸提交，意图文字/图片300→0次重复提交；呼吸/滚动/粒子保持原路径。跨地图与控制器共享native控件、部分成功后返回false/throw均有RED→GREEN；两次Important拒绝及修正证据保留。Root实际两raw场景共13项与独审通过；没有手机FPS/P95/冷载结论，actor覆盖页重建仅调查、本批未动，实际卡顿原因与AC3保持未验。

2026-11-01 M4覆盖暂停切片：4f42212同battle菜单/地图10轮actor创建/销毁10/10→0/0，模板mock控件350→0。显式临时暂停保留容器，默认false仍卸载；新Host回归验证完整run/RNG/事件不变、旧输入、暂停、换battle、死亡/终态、settle、失败清理及恢复，既有粒子/死亡/菜单/原生生命周期和工程门禁通过。证据docs/evidence/m4-overlay-suspend-20261101/；完整精确SHA CI与独审另验，原生美术关闭计数不能外推其成本，实体手机AC3仍未验。

2026-11-02 非视觉尺寸提交切片：真实Host复现隐藏奖励区3次render尺寸18→0、真实奖励按钮打开picker后入场1次update尺寸6→0；模块首帧后300次重复尺寸1800→0。仅六目标SetSizeDelta成功写缓存与无回指controller token接线，位置/可见性/行序/动效/业务不改。十组边界、三负控、真实Host完整run/RNG及九按钮字段不变、五项相邻Lua通过；固定hash Luacheck恢复后quality/architecture/static、四关键变异、四原生合同及syntax/backlog/diff通过。证据docs/evidence/m4-reward-size-cache-20261102/。独立复审通过，待最终提交绑定与托管完整CI；未push/合并，无实机性能结论，AC3及任务状态保持。

2026-11-02 PR465已合develop de5607ba8edc0701c2545a587c85aefd499281b4，原尺寸切片记录保留。本次fresh单槽查询不使用缓存、不简化任何药水候选规则：三药水真实Host单render候选模拟6→4，完整run/RNG不变；34定义parity、槽位/目标/状态边界、无refresh旧Use拒绝及恢复真实Use通过。原生setter中注入公开Run.play的合成重入证明旧frame缓存不安全；组合465后注入改同节点SetAnchoredPosition并显式断言执行，旧frame-cache负控仍被原fresh断言杀死。独立切片及组合定向验证、负控、工程门禁证据见docs/evidence/m4-potion-slot-view-20261102/；现线性集成base为de5607，集成内容提交ad7820030efc78ae2ae5c64e3d2b087a3466621c与历史827ca09源码/测试逐字一致。新PR精确SHA完整CI仍待验；未做手机或官方客户端测试，不把离线计数当手机性能结论，AC3未勾、任务状态不变。

2026-11-02 牌库注册生命周期：真实 DeckUI/Controller 与共享原生 Grid 销毁夹具复现关闭一次 records 27（基线14）而回归先红；仅保存原 hit，确认 item 死亡后复用 unbind，刷新后及隐藏/详情 update 回收，不解绑存活复用对象。修后12牌重复1/10/20次关闭均14条、零死亡注册，300次非手柄 sync 扫描82200→4200；7组生命周期/旧输入/选牌/真实Host完整run与RNG、原生合同6项含两负控、相邻7 Lua入口、布局6项、工程/架构/静态/语法及4关键变异通过。证据 docs/evidence/m4-deck-controller-lifecycle-20261102/；独审与精确SHA完整CI另验。无手机FPS/加载结论、无官方导入/实机，AC3及任务状态不变；本轮只本地交付，未推送/开PR/合并。

2026-11-02 PR471完整CI在Windows9/POSIX6实际失败：pr323-deck-lifecycle第二负控仍匹配旧单行清理，唯一锚断言1≠2；不是基础设施豁免。仅适配该入口两行锚点/变异字符串，保留单锚、非零及GetChild invalid-object断言；生产、Lua回归和冻结历史fixture未改。作者原失败复现及ui-mock5项通过，独审pr323两项通过；全树搜索无其他可执行旧锚，原始失败和回归记录见同证据目录ci-anchor-repair。修复后精确SHA完整CI仍须重新验证，AC3与任务状态不变。

2026-11-02 意图几何窄切片计划：已从最新 develop fafcc29 的真实 renderEnemyIntent 重新复现，300帧单敌图标/数值/点击区 size与position各900次，其中各897同值；四敌各3600/3588。仅为六处原生几何写入复用成功缓存模式，按弱native键与无回指binding token隔离，false/throw和重入失效，新对象/重绑/尺寸位数变化继续更新；先红后绿与有序写入/隐藏返回/生命周期定向回归，不改视觉、粒子、动画、输入和玩法。PR473评论6591476184已认领；只本地实现待独审，不代表手机FPS或加载改善，AC3未验且状态保持。

2026-11-02 意图几何切片本地验证：仅renderEnemyIntent图标/数值/点击区六处尺寸位置成功写缓存，弱native键与无回指binding token隔离；重叠setter及其false/throw均不保留不确定承诺。300帧1–5敌size/position各900n→3n（首帧后零同值），真实Host挂载BattleUI300次update各900→0；完整run/RNG、几何/可见/点击字段、idle动画与覆盖返回保持。21组边界、7项JS入口含5精确负控、8份相邻Lua及6原生合同通过，工程测量/架构/静态与syntax/backlog/diff通过。证据docs/evidence/m4-intent-geometry-cache-20261102/，构造失败与最终基线RED均保留；仅本地提交待独审，未推送/PR/合并，完整精确SHA托管CI待验。无官方/手机/FPS/加载结论，AC3及任务状态保持。
2026-11-03 赛后排期：m-5 → M7 产品体验；任务状态与未验 AC 保留。未定新截止日。

M9第二批复验战斗refresh绘制2→1、五张静止牌300更新几何方法7500→0、药水drag候选2100→1500；所有输入/失败/重入及有序旧新轨迹保留。见docs/evidence/m9-runtime-20261103/README.md。仅工程事实，无官方同候选手机证据，AC3及状态不变。

2026-11-07 看板核对（develop 2c85bc61）：实现类交付已按历史记录保留，剩余 AC 待同候选官方/设备验证；当前无在途 PR，状态由 In Progress 归 To Do（待验）。

2026-11-08 Owner明确授权PR557定向轻量2D完整候选实验及本轮键鼠；task:pick仍HOLD，保持To Do与未验手机AC，不绕过Sprint正式集成。独立树feat/lightweight-2d基于develop d8a57cae；复用TASK100证据归口，启动/艺术计数先行，完整候选、独审及官方设备分层验收。

本轮已提交初版PR558，真实官方早期菜单/选角ready及操作通过；源码GIL独立读回又发现14051静态控件和旧底BGM挂载。追加独立flat卡框切片（语义父/图标/文字/输入不变）将静态减至11111，A原艺术原框/B轻量艺术原框/C轻量艺术flat框分别打包隔离因素；空底消除遗留图。新增默认投影审计RED→GREEN保留非默认/增删/额外图负控。实体手机AC3仍未验，状态不变。

2026-11-08 PR558冻结311089f9精确Full与源码独审通过，C官方首房闭环与C60正式startup分层留证，完整UI仍未过。独立sourceDirty E1两隐藏页native SetActive得到PC菜单51.70/选角53.65 FPS短窗与合法新Run恢复、Neow/首战拖牌证据；只支持继续实验，未声称稳定60或手机改善。显式开关源码接入与E2边界实测继续，To Do、负责人及手机AC3未验保持；入口experiments/native-2d-vertical-slice/IMPLEMENTATION.md。

2026-11-14第二轮状态纠正：已有3/4项AC通过及既有实施证据，剩余未完成要求属于后续验证或接续。 状态表示整个任务的完成进展，不表示当前有执行者持续占用；保留原未验AC、负责人、依赖及历史证据。更正过去把已开展待验事项退回To Do的处理。
2026-11-15手机新证据与逐字时间在docs/backlog-details/MOBILE-QA-20261115.md，所有本轮新增验收项均保持未勾，历史成果不重复实施。

地图顶栏卡组独立切片基于 release 8af38667。正式资源 Host 按实际顶栏打开 80 张牌，首开地图重绘 1→0、牌框位置提交 1704→408、卡定义计算 93→12、索引探测牌面绘制 1→0；打开关闭地图重绘合计 3→1。关卡组保留地图滚动，旧触点拒绝，卡牌排序与回收、可见槽就绪和原有规则不变。离线计数不代表设备耗时，手机验收继续待验。

本版战斗牌堆反馈切片：非空抽牌、弃牌、消耗堆在原生网格同步返回卡位时当次点击发布。异步网格继续核对当前可见卡位。省掉牌堆中 V4 非手牌的空出牌模拟，减少卡框和网格的重复原生调用。正式布局离线用例已覆盖空堆、0/1 基索引、异步回调、回收、排序、旧输入与 V4 实时说明。手机和官方客户端端到端延迟继续待验。

进入反馈与地图热点修复经 #874 合入 Release，固定提交 8125d64dfe7796b2da957072c023b54d7cc7d740。正常章内缓存的配对离线营地核心 P95 224.90→21.14ms，七类节点与恢复定向通过；冷缓存、高争用及实体设备仍保留验收。Develop 回流沿用正常合并队列。

只读牌库分页切片从 develop 00229683 接续。正式构建只读永久卡组、初始牌组、抽牌、弃牌、消耗堆统一 5×2，共用十个惰性创建的卡面；保留选牌 Grid。独立性能、资源输入和产品复核证据见 docs/evidence/deck-pages-20261122/。Host 复现暖开、换页、静置与旧手势，正式设备、GIL 及部分尾部收益保持待验。

2026-11-22 Owner 将当前版本输入范围收口为键鼠与触屏。#899 同步移除全项目手柄注册、导航字段、手柄提示及地图手柄翻页控件。保留牌库 5×2 和键盘左右键，输入盖板和旧触点继续按各自 owner 与绑定世代验证。ADR 0003 记录决定和未来恢复条件。正式设备验收仍待完成。

2026-11-25 v2.1.1 已上线封板。旧版与 Beta 的单名玩家实测反馈见 docs/backlog-details/TASK-4.21.md。AC 3、5、6 所需的同包设备、计时及原神客户端加载定位留待后续版本，当前状态继续待验。

2026-11-30 路线图：保留 hotfix/v2.1.2 既有证据，当前 HEAD 2bdee91d。沿用已获批三档画质、性能与容量。Builder：Codex performance 子代理；WriteScope：src/lua/abyss_game_ui_navigation_view.lua（独立工作树，仅最小静态错误修复）。继续核对同候选 PC、实体手机、容量与负载、重开/退回主页/正常结算；禁止用新包替换已验同一工件。

同一 Builder 的第二项 WriteScope：src/lua/abyss_game_ui_input.lua，仅解决 #1178 引入的输入复杂度门禁，保持行为与现有质量门槛。

隔离源码修复 63411e5814eaae145cee2e7a87161c458b2bd051，基于远端 Hotfix 2bdee91d：消除未声明 minimal 与 Game UI 输入复杂度超限，保留菜单行为。流水线和正式候选仍待验；旧 Full 失败、部分场景层数超过 5,200、丢弃队列及地图重入继续按现有证据核实。

三档画质源任务为 Fork A 的 TASK-116（#1169，8779a757）。主仓在途 #1018 的仓库卫生记录亦使用 TASK-116；保留两条历史身份与固定出处，当前 Hotfix 映射使用已存在的 TASK-4.21，避免将两个 ID 相同的记录合并。
<!-- SECTION:NOTES:END -->

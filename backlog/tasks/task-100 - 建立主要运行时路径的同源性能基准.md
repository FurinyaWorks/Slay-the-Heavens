---
id: TASK-100
title: 复核当前候选热路径基准（已有工具与样本保留）
status: In Progress
assignee:
  - Furinya
created_date: '2026-11-06T01:46:00Z'
updated_date: '2026-11-29 05:03'
labels:
  - 待验
  - delivery-verify
milestone: m-8
dependencies: []
documentation:
  - docs/backlog-details/M7-SCOPE-GAP-20261105.md
  - docs/backlog-details/TASK-100.md
  - docs/backlog-details/TASK-100-VISIBILITY-CURRENT-20261107.md
priority: medium
type: task
ordinal: 163000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
已有局部VM和快照数据不足以证明启动、战斗、地图与奖励整条路径成本；补齐同源基准以定位真实工程热点，设备体验继续由M8验收。架构及协作优先。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 同一源码、输入及种子下覆盖冷暖启动、战斗回合、地图菜单奖励切换，记录模块加载、原生写入、快照、内存和总耗时
- [ ] #2 至少三组可复现配对样本报告P50/P95与调用次数，原静止300帧重复提交有绝对计数；整体路径无未解释回退
- [ ] #3 优化以行为等价、独立审查和实际合后Full验收；无官方候选设备证据保持UNVERIFIED并明确交接TASK-4.21
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1.复用现有Host与运行时夹具，固定当前源码摘要与确定输入。2.实现有界的代表路径离线测量入口，区分真实调用计数与VM时间，不改生产架构。3.定向合同测试及独立审查，记录未覆盖设备与完整前后比较；本切片不宣称任务完成。

4.按Owner集成要求保留原#523，以实际合入的#521/c685409d建立线性接续，不强推、不引入合并提交；刷新schema2三VM来源与分项，保留历史证据和未勾AC，完成精确独审及原生Full/队列/合后验证。

2026-11-07：复用#532已审六intent控件增量，在当前核心加#538候选依赖组合执行一次原48样本固定协议，不重采求绿；依赖实际落地后核对494输入同源，和既有成本/协议/回滚保护共用正常Full与独审。

2026-11-29 本轮收口，目标 hotfix/v2.1.2：从 dd410cdf 建立独立 fix/v212-cover-lifecycle。保留完整 game_ui_visibility_failure 的失败证据，限定只读 browserShell 的延后绘制，恢复普通牌组及强制选牌在原生页面异常前的退休顺序；正式浏览器仍须保持单次绘制和零遮挡手牌预览。菜单历史快照只逆映射 #935 的已批准间距与 8cff1cb8 的显式 outlineOpacity，保留原完整 hash 与实际操作断言。验收既有完整 visibility、runtime UI hotpaths、deck-browser reveal/reuse、AUD01 与完整 noncombat-v25-layout，并由独立子代理复审。正式浏览器同义异常另做故障注入，不以普通路径通过替代。AC 2/3 继续保持待验，最终组合 SHA 再跑 Full、Licenses、有声 GIL 与性能证据。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #523 首份离线Host全路径基线已实现：固定实际seed、源摘要、三次独立VM、冷暖构造/回合/300帧/卡组/奖励，调用计数一致；4项定向合同测试通过。证据与边界见docs/backlog-details/TASK-100.md。尚非优化前后对照，无官方设备及合后Full，全部AC保持未勾。

补充schema2逐阶段原生方法/属性名计数及总数一致性门禁，6项定向测试通过；一次诊断定位300帧写入来源，非优化结论。待#521最终组合刷新正式三样本/源摘要，不复用旧核心证据。

以#521实际合入c685409d线性接续#523/5439b658，原分支与两份历史报告保留；新schema2三VM的491来源逐项一致，11阶段计数和分项一致，wall P50/P95为5746.400/5771.628ms，仅离线基线。运行时6项与库存8项共14/14；当前742JS/1401Lua与冻结741/1401收据分开验证，原17/13分片、timings与预算不改。CLI1.55.3 doctor报告既存5组重复ID未修；精确独审、托管Full、队列及合后验收继续，AC未勾。

本轮六控件定向26/26与完整20,329,626字节Host图相等；原48样本历史不覆盖。新的唯一48 freshVM主样本P50 4910.378→4695.674ms、P95 6858.818→5887.821ms，配对几何比0.946670604，原固定bootstrap单侧95%上界0.990271897，满足原判据。来源494项、原协议不变，旧不利证据保留；技术报告TASK-100-VISIBILITY-CURRENT-20261107。官方/FPS/手机UNVERIFIED，#538待实际合入和精确组合独审/Full/合后，全部AC未勾。#526成果已确认保留于#532后按Owner授权关闭，源分支保留。

#538已于2026-11-07 02:03:07 UTC经原生队列正常合为2c85bc61；queue Full42323846768成功且35作业/不可变收据/三状态与实际squash核验通过。本批仅FF该真实基线并自行重建data/UI/theme，494输入全匹配0drift；保留测量时landed:false记录为历史，不重采样。当前组合精确Full及合后仍待。

2026-11-08接续Owner授权PR557轻量2D实验，独立树feat/lightweight-2d d8a57cae。只增加本轮同源艺术创建/驻留/重复提交诊断，既有负责人与状态/AC保留；不重做旧基准、不把离线控件计数当手机FPS。

2026-11-08 PR558冻结311089f9已获独立复审及精确Full成功；C实际首房领奖回图和主动放弃结算有原图，原C2清理失败保留，另次C60正式startup通过、完整UI仍未过。独立sourceDirty E1原生两隐藏页停用实测菜单51.70/选角53.65 FPS（同机60上限短窗），日志false→true及合法Neow/首战拖牌通过；不借认C、不归因手机。显式开关源码接入与E2边界诊断继续，负责人、Sprint、任务状态及未验AC保持；入口experiments/native-2d-vertical-slice/IMPLEMENTATION.md。

2026-11-14逐项对账：同源Host基准、visibility样本及原SDK结果均已交付，复用现有工具；未覆盖当前生产候选完整冷暖路径的测量继续保留，不把旧样本当当前，也不重造基准工具。

2026-11-14第二轮状态纠正：已有Host基准、visibility配对与SDK阶段记录，当前候选完整覆盖待补；工具及研究已开展，不应标To Do。 更正上一轮将待验统一退回To Do的处理；未勾AC及独立审批保持，In Progress表示工作已开展，不表示有人正持续占用执行窗口。

2026-11-25 Hotfix 正式配置验证接入现有 Performance regression。沿用正式有声参数和生成器，覆盖冷启动、首战、十手牌、三次出牌、牌组冷暖开与退场重进。旧全量解码、地图查询、粒子同值提交与选角摘要均有单因素负控。六档轻量压力和正式 Host 分开读数；合入及平台待验见 v2.1.1 性能证据和 PR。

v2.1.2 收敛排查发现官方牌组遮挡时，兄弟原生回调失败可遗留可见怪物；重入关闭/重开又可让旧清理误释放新手牌资源。已补遮挡前局部退役与代际检查，保持最终完整绘制一次、隐藏手牌零预览；18 个异常/重入场景及 5 个变异检查通过。独立重跑 14 组 AUD/可见性/手牌回归通过，邻接原生资源测试通过；菜单完整旧快照按已合入的精确变更还原，商店美术旧夹具补真实货架打开入口后原 30 场景通过。此为 fix/v212-cover-lifecycle 工作片验证，正式 Full、Licenses、同 SHA 有声 GIL、正式性能和设备验收仍待最终组合，AC2/AC3 保持未勾选。

最终独审补获并修复 UNKNOWN 粒子销毁回调重入的失败恢复退化：成功的新完整绘制保留，未完成的新绘制清理失败资源；原异常继续上抛，下一次普通 refresh 恢复，与 dd410 基线一致。最终 browser 文件 29/29（19 正向、6 变异及原场景），原生 19/19、工程检查通过；memory_capacity_audit 独立复跑 art lease 和粒子/成功新视图边界并通过源码审查，根协调独立核验原始探针和日志。保持发布 BLOCKED，等待最终组合正式证据。
<!-- SECTION:NOTES:END -->

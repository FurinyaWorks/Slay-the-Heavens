---
id: TASK-100
title: 复核当前候选热路径基准（已有工具与样本保留）
status: In Progress
assignee:
  - Furinya
created_date: '2026-11-06T01:46:00Z'
updated_date: '2026-11-29 11:38'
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

2026-11-29 Owner授权 v2.1.2 正式性能兼容：独立 fix/v212-formal-performance 从 dd410cdf 起，逐文件回移 develop 32a152 的正式 workflow、同包读回、六档配对与发布验证闭包；先以 frozen Git package/branch/GIL receipt 和已批准 scene 源码选择 2.1.x 共享 V25（0 chapter slots）或 2.2.x 章节（249），未知合同拒绝。TDD 记录真实 2.1.x 红绿、2.2.x 未删场景、伪造版本/场景/恢复负控；14 core+8 Act II、6档×3反向配对、20%信号、OOM与恢复、同源有声GIL和原工具pin全部保持。只改测试/发布辅助，普通诊断保留；不带2.2美术/玩法。最终由root组合运行时与历史闭包后冻结同SHA跑Hosted Full/Licenses/GIL/正式Performance；设备和官方容量未测继续UNVERIFIED。

2026-11-29 继续收敛实际 f63540f8：独立 fix/v212-retirement-followup 修复三类实证遗留边界。ChoiceGrid 清理传递当前epoch/绑定，首次原生查找后检查owner；node按钮frame/reference/Neow/rounded在每次原生读写与颜色回调后复核owner；真正releaseRun清除失败Match的retry引用，临时遮挡继续保留重试。保留原生失败传播与全部原断言，扩展已有AUD15和真实官方样式回归；latency/memory只读独审后再冻结，同SHA Hosted Full/Licenses/GIL/六档性能/官方容量及设备仍待验。

2026-11-29 继续 Owner 授权的 hotfix/v2.1.2 Full 收口：从实际 #1116 合入 412de116 建立 fix/v212-host-ui-contracts，仅处理 Hosted Full 46229601798 的 Host/UI 交互失败。先核当前行为与 #908 药水点按、#930 设置许可、AUD 牌组复用合同，再修真实缺陷或最窄失效夹具；历史来源链由并行 history 片维护。Host 多行注入保留唯一边界与负控，并覆盖 LF/CRLF；官方 targeting、药水 fresh-state、牌组返回及强制选牌逐项原样复现后定向验收。沿用全部原断言和负控，不降低 CI/工程门槛，不重开性能模拟矩阵，待独审与最终组合 Hosted 证据，状态和 AC 不变。

2026-11-29 根据 f635 Hosted Full 46229601798 的真实失败，独立 fix/v212-native-build-regressions 从已集成1114–1119与1116的412de接续：先复现构建root/音频路径合同、原生素材控件增量与绑定/店面生命周期、官方素材几何与实验preview既有命名。只依据已批准Git来源更新过时测试输入或修复实证缺陷，保留所有原断言意图、生产root拒绝、art flags/资源/容量阈值；不重复已合入修复。先红后绿，逐组限定验证并交独立复审，最终组合重新跑Hosted Full/Licenses/GIL/正式性能；设备与官方容量仍待验。

v2.1.2 怪物命名夹具收尾：原75170基线四文件9项为5绿4红。复用已合#1129/f8edfd72的 released-encounter-identities 精确3ID与7个enemy/move配对表，撤掉重复helper与source-intent-descriptor修改；只追加#949的3个source encounter名称映射，修另3个测试消费者。原126向量、oracle脚本哈希、42物种/130招式和素材来源文件哈希保持；最终运行四文件组合及有限别名/错误当前身份负控。不改生产数据、游戏Lua、素材或预算，独审后并入最终真实源。

2026-11-29 /root/latency_audit：hotfix/v2.1.2 / fix/v212-source-name-contracts 已吸收实际 67d12cd2；卡池 #1129 和 class relic #1133 原字节继承，不重复提交。本片只补 merchant/relic selector/class-common/economy 测试期望里的 #949 精确名称桥接，当前生产 catalog 仍原样执行。保留原 JSON/Lua 向量、完整目录历史哈希、generator、RNG/顺序/付款/回滚负控；不做通用状态别名化。原75170八文件17项为6过11红，新增class-common/economy四项为1过3红，均留原日志。完成十份现有JS回归和源名/队列/熵漂移负控后独审，原始输入不改。sts1-relic-pool-catalog与relic-query历史来源由history接续；最终同SHA Hosted/GIL/正式性能和设备仍待验。

2026-11-29 v2.1.2 intent 夹具收口（latency_audit，目标 hotfix/v2.1.2，基线 a55b1efa）：沿已合 #1128 的 compact/detailed 真实 UI 合同，在独立 fix/v212-intent-preview-fixtures 修正 Artifact 支持夹具的读取入口，保留原7个 Lua 文件全部语义断言、顺序、回滚、RNG与原超时。先运行 node --test tests/intent-artifact-preview.test.mjs 留存首个真实红，再完整运行同入口7链；补 compact 与详细卡区分的负控，不修改生产或 root 其它 live fixtures。源码通过后交 root 独立复审；Hosted、GIL、设备验收分别待验。

本片以 2893793a 的真实 hotfix 为基线，在独立 native-fixture-boundaries 工作树复现候选模板注册、音频每次输出、背景原生启动、敌人状态点击和 Windows Fengari 长参数失败。保持生产 Lua/data/art、原断言和预算；先判断状态点击是否产品缺陷，再以真实输入/OnUpdate、显式模板 schema 与短入口修夹具；保留原样红、正向和原变异负控，独立评审后交根协调集成。最终同源 GIL、Hosted Full 和设备读数仍待最终冻结验证。

Figma map native spike 独立片基于实际 cfb35869：先原样复现两场真实胜利后找不到可选节点，核 #902 已移除 controller focus 与真实 slots/roomFx/hit。只修过期测试目标查找，不改实验实现/生产代码；保留 Nodes.enter、Run/Map/RNG、滚动、动画、控件与原生写入预算原断言，以完整原入口及锁定/隐藏目标负控验证，最后精确身份独审交根协调。

2026-11-29 latency_audit 接续 Full 查漏 UI 夹具：在 fix/v212-detail-surfaces 从 22075921 独立修 Maw/Growth、Orb Walker、Transient、Jaw Worm、Nemesis 的真实 compact 与 detailed 表面及 game_ui 原生 title-ready 入口；先留原6文件失败，保留规则、完整状态、RNG和原UI断言，再做对应可见文本与旧入口负控。detail-latency 已确认为合法 card help 触发冗余全战斗绘制，另立最窄生产修复片，不在本夹具片放宽零full-render断言。最终同SHA Full、正式包和设备验收仍待完成。

2026-11-29 Owner授权 Full 查漏命名片，目标 hotfix/v2.1.2，基线 e7b73281：先复用或运行原样红例，按 #949 精确 Git 改名合同对齐 cross-act 固定队列预期、Prismatic full320 固定卡名、Boss 组件队列和责任复杂度 helper 名；按 #796 核怒气图标映射。仅更新有限预期/夹具，不改生产、原始向量、oracle/hash、完整 RNG/失败回滚和复杂度负控。数量/分页另片处理；定向红绿后独审，最终 Hosted/GIL/同包100Run及设备仍待验。

本片 Boss 原样实跑越过旧源名后，第5组继续发现 #931/ce9fb628 已批准的首领宝箱标题差异；只更新该固定 expected 为首领宝箱奖励 · 3 项，保留完整7组真实领取/过期手势/重启/空池 Circlet/缺定义原子拒绝断言，并交 history 对真实新 Git 字节登记旧来源。

2026-11-29 Owner授权布局数量片，目标 hotfix/v2.1.2，基线 e7b73281：复用 lightweight 原62!=61红和 relic-view 完整5过2红，按 #864/6438b65c 新增 cardFocus 的单一49装饰控件增量保留原61/2940/2989基线；按 #928/332d5192 将12个遗物槽和2个分页按钮精确区分，保留原槽位/画布/HUD/相邻点击区/真实地图检查及原重叠、越界负控。单独核分页模板结构；已发现默认profile实际 previous 点击区左侧超画布1px，另报协调者，不以槽位回归通过宣称该边界已修。不开宽容阈值，不改生产。

2026-11-29 Owner授权单独修默认遗物分页1px真实越界，目标 hotfix/v2.1.2，基线4d629da2：先以实际生成默认/official nativePageLifecycle profile和真实renderBar首中末页实测，保留1280x720画布、12默认容量与原38x44点击区；在既有relic_view_input加入当前native位置/尺寸、画布和相邻点击区断言，原触点翻页/首尾/旧token失效断言不动，先红后只作最小位置修正。正式25槽与mobile11槽同步核查，不改点击尺寸、玩法、资源或预算；源码独审后等最终同GIL100Run和设备验收。

保留 e558 为 quality 合入前的固定证据，以 #1169 b44daff 为起点接回原7个 runtime 边界和2个既有测试。保留 QualityRoots 的 cacheKey/managed/实际 root 读回、A/B/C 几何与槽位工厂、遮挡退休、handPaint 与选中动作归属；重验原 default/official help、原移动端5种释放，补真实生成 A/B/C 工厂、动态原生提示文本及菜单返回继续后的 C 档。root 单独负责基线 scope 与正式计时边界，不改质量阈值、资源门槛或正式 phase。

基于实际 #1173/d5fa85da，仅修 shared official/STS closeout 的当前 quality 原生前提。先保留 runOfficial 静态48框原红，再在现有 game_ui_fixture 显式opt-in绑定实际candidate-local模板id/name及原质量/标题/提示/遗物/奖励/节点材料owner。既有已提供ports不重复创建，缺绑定立即失败；默认/历史STS_UI_BASELINE与原fixture调用不变。读取动态可见native提示控件和实际几何快照，保留全部文字/顺序/边界/五种释放/退出取消断言。验证原6个refined入口、当前STScloseout、原非refined入口和实际native文本/几何负控；不改生产、预算、runner或时限。

2026-11-29 Owner 授权接续 hotfix/v2.1.2，第一片为历史校准来源修复：基线 dd410cdfba19475b99ae3e2aa89a5d1aa36d2e7c；已实际复现 73 项中 47 项来源闭包失败。独立分支 fix/v212-history-evidence 仅补已合入 Git 身份与旧 receipt 之间的精确来源接续，保留全部历史 before/after oracle、不可变 archive、业务断言、阈值及负控。验收为完整 73 项重跑、未知来源/单字节漂移/缺失与重复库存负控、具体来源提交映射，以及协调者对精确 diff 的独立评审；随后由协调者在冻结 hotfix SHA 触发正式 Full/Licenses/GIL。AC2、AC3 和已有状态不提前勾选，不发布 master。

历史预测合同收口（目标 hotfix/v2.1.2）：依据 docs/CI.md 已存在的 2026-11-07 Owner 决定，将重复的 menu 预测准入明确归档为 dd410cdf 历史检查点；895 JS / 1439 Lua、成本文件、调度算法和 18/16 形状均从真实 Git bytes 生成并提供 --check，保留原菜单断言及 30/20 分钟数值。现行 raw Full 继续验证最终全部发现、未知成本、完整唯一覆盖及 45/30 分钟执行 guard，30/20 仅诊断；不声称新候选 live forecast 通过。新增来源/漂移负控，最终由独立评审复核，AC2/AC3 不提前完成。

Hosted Full 来源扩展收口：据 run 46229601798 的 f635 完整失败日志，149 个失败 JS 文件中历史来源/校准组由本片继续处理，99 局部通过不代表 Full 恢复。先以 8 个真实代表文件区分 CI reader、生产 source epoch、隔离 copier、历史 cwd、725 旧库存；仅在明确历史断言入口绑定真实 Git 全文和 fresh raw owner，保留原 hash/阈值/业务断言/负控及当前完整 Full 发现。数据/启动组、素材/构建组、Host/交互组由并行片负责，最终按实际组合源与完整 Hosted 证据验收，AC2/AC3 保持待验。

2026-11-29 历史来源查漏：六个原入口在 e82f 完整 54 项复现 27 红，限定 class-potion 四 owner、Colorless/Potion/Reward/Session/Round3 与 PowerShop 公开来源边界。保留原 4/5/116 owner、全部 hash、读序、错误、负控与超时；历史域显式完整 canonical reader，当前域从隔离目录实际 import 公开 facade 并鲜验真实完整运行时前后闭包及逐 owner 漂移/缺失。只对本片精确 whole-file wiring 后继做原 cohort 接线；最终 actual Git 源冻结后 --check、原入口和独审，Full 同 SHA 等最终门禁，AC 不提前勾选。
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

正式兼容基线：v2.1.1公开发布源06c2577与热修dd410cdf的 scripts/v25-battle-scene.mjs 均SHA256 7456e0019b9762ee2d81a75ff6ee773f69cf7df38a0ce9cc9664231baea09beb。当前develop 32a152 verifier无条件要求249，不能接受2.1.x实际共享背景；版本合同必须由冻结源码选择，不得报告自报或缺场景fallback。

v2.1.2 正式性能兼容：在固定 develop 32a15219aecd145c59cb1b2fcf477e5556766e5d 的正式依赖闭包上，按冻结 Git 工程版本与批准布局源码选择 v2.1.x 完整 V25 共享背景/0 章节槽或 v2.2.x/249 槽；保留 14+8 阶段、六档三组配对、20% 信号、极端 OOM 与同包恢复及精确 GIL 托管合同。对真实 v2.1.1 原包和 dd410 有声候选独立读回完整背景摘要，实际 GIL 的 core 14 与 Act II 8 阶段通过，伪 249 槽拒绝。修正既有 REVIEW_REQUIRED 状态重算不一致，真实信号仍阻断发布。已授权精准回移 Quality impact 内 Hotfix→master 五行校验接线；Full 矩阵、阈值不变。保留 hotfix 原 shop_timeline 18 帧，不回移 develop 45 帧。45 项正式合同、19 项 observer、10 项 GIL 邻接和语法检查通过。本记录不代表最终组合 SHA 的 Full/Licenses、Hosted 六档正式性能或官方容量/设备验收完成，均待冻结后验证。

本片 Quality 五行接线的精确逆变换已通过负控；补齐全部原始 LFS 输入后三个 Quality 邻接文件 23 项为 16 通过、7 个旧工作流投影失败，原因是外层历史来源包尚未登记新增完整 Quality 源。后续 history slice 由 release_gate_audit 基于真实最终 Git 端点补齐 before/after 后原样重跑；本片不宣称这些 7 项或 Hosted 正式门禁已通过。

实际 f63540f8 上独立原生探针确认三类遗留缺口（非#1112新增回归）：ChoiceGrid旧清理可释放重入新卡面的租赁，首次原生查找后销毁仍继续取子控件；节点frame/reference/Neow/rounded在原生回调退休后继续写旧控件；失败Match重试闭包在真正弃局时保留Run/Map/flow。fix/v212-retirement-followup已为清理/逐次原生边界传递同一owner检查，并把纯状态retireMatch移至releaseRun，临时遮挡保留重试。严格GC三个旧owner清空，新卡面租赁保留，getter/色值/可见性/子树回调探针通过；两份扩展AUD15和官方节点16项通过。工程/架构/语法检查通过，未改阈值。game_ui_exit按#930/39ba96已合入菜单许可修正旧夹具：先验证牌组内菜单触点拒绝，再验证退出取消恢复，未绕过真实输入入口。latency与memory保持独立只读复审；最终提交ratchet、完整历史校准和同SHA Hosted Full/Licenses/GIL/正式性能及官方/设备验收仍待收口。

最终运行时独立评审在未上传的候选 4ea3f322 发现同 NodeUI 二次 Match 翻牌文字不可见：弃局误丢活控件的 masks/headers 恢复元数据。已补先红后绿的同界面新局翻牌回归；弃局仍清 epoch/clock/retry 所持旧 Run/Map/flow，仅引擎销毁才丢控件恢复元数据，同时保留失败结算临时遮挡重试、严格弱引用回收检查。旧候选不作为发布证据。

Host/UI Full 夹具收口（基线 412de116，fix/v212-host-ui-contracts）：Windows CRLF 让 current Host 多行观察点注入在执行前失败；仅在测试驱动读取处统一换行，LF/CRLF 同输出与缺失/重复锚点拒绝均通过，生产完整源身份核对不变。官方两项药水夹具接回已合 #908/64b74fc 的点瓶→Use→点敌人合同，保留拖拽取消、无战斗模拟、实时HP与pendingChoice变更后的资格重验。两项牌组夹具按 #1093/a8c44cdc 的父容器隐藏和卡面复用验整条可见链，继续断言隐藏hit退役、迟到点击拒绝和Run/地图/RNG不变。强制选牌按 #930/39ba96 拒绝设置且保留同token，完成选择后恢复原菜单往返；奖励选择原往返不动。官方4项、session1项Fengari通过；Host原输入对照1项通过，strength八项完整覆盖，首次最后一项历史VM固定30秒超时保留，独占按原阈值复跑通过。三个原生负控（恢复拖瓶使用、隐藏hit仍收输入、强制选牌允许菜单）均被断言抓住，原四个Host语义变异仍被拒绝。syntax/1320源文本通过；本片只改测试与本记录，不改产品Lua或门禁阈值。历史source-epoch五项由并行history片接续，最终组合Hosted Full/Licenses/GIL/正式性能及官方设备验收继续待验。

正式 Full 46229601798 暴露 v2.1.1 已批准 #949 命名整改的库存声明与回归输入未同步：raven_adept 渠道和 exordium_thugs 成员排序、Golden Wing/Joust 真实选项、Black Star Boss 队列命名。当前修复只同步库存/核验器/测试，游戏数值和资源不变；保留旧 142 遗物 ID 与完整来源目录摘要，通过精确已批准名称映射核验。实际 Lua 库存命令已通过，四份定向套件正在执行；整包 Full 和最终发布凭证仍待完整收口。

2026-11-29 /root：实际 Hosted Full 46229601798 的 launch/content 红项已按 #949 的批准身份重命名修复。正式库存命令 PASS；Black Star/current ledger/louse 定向24项通过。首次 launch 套件因未物化原 LFS 归档在导入期失败，按原 oid/size 补齐8项后原套件38/38通过；最终 two-act-selection 全套6/6通过，含无交易假成功、禁用奖励两项原负控。原142遗物ID哈希、完整Boss队列、原catalog哈希、独立RNG/向量保持；实际库存仍直接校验当前原数据。只修库存声明和测试/验证器，游戏行为数据不变。待独审、精确合入及最终同SHA Hosted Full/Licenses/GIL/正式性能。发布仍BLOCKED。

v2.1.2 构建与素材回归片：以已合 9abb1f50 为基线，正式音频 builder 在创建输出前执行原美术准入；实验预览同步已批准遭遇命名与真实 selection generation。测试按已批准 #793/#834/#887/#897/#902/#903 当前界面修正入口、商店真实展开、旧快照精确逆投影和实际文字框，保留冻结哈希、原断言及容量阈值；不改游戏 Lua、数据、资源开关、Full 集合或性能预算。定向证据：音频/准入 30/30，模板最终 6/6，入口32开关组合7/7，素材上下文20业务项通过，预览/theme15/15，移动排版15/15，最终界面几何1/1；JS syntax 与工程门禁通过（2条显式历史warning）。official两文件25项中22通过、3个旧来源断言待history最终Git登记；portrait/default组合13项中12通过、1个挂载来源断言同待登记。最终组合 Hosted Full、正式同包GIL与设备容量/性能仍待验，未完成Task100 AC。证据位于 memory-capacity/native-*；待独立复审后交根协调集成。

v2.1.2 怪物夹具：75170原四文件9项为5通过4个名称红；在f8edfd72复用已合#1129精确identity helper，不重复身份表，source-intent-descriptor保持其合入原字节。最终只改另3测试、共享helper增加3个source encounter映射与TASK。完整四文件9/9通过，126组HP/AI/CurlUp/交错随机流、42物种/130招式及素材来源哈希原样验证；扩大enemy、enemy/move配对、source名称及错误当前ID四个loader变异均被预期断言拒绝。原oracle脚本/126向量/意图证据/素材catalog四份全字节SHA与Git基线相同；不改src/data/art/tools、无新增顶层测试或预算变更。修改JS语法检查通过，证据 memory-capacity/naming-shared-*；等待独立复审和最终组合Hosted，不勾Task100未验AC。

2026-11-29 /root/latency_audit：固定source名称片在实际67d12cd2继续，原字节吸收已合#1129 class-card和#1133 class relic，不重复其来源。当前仅改merchant/relic selector/class-common/economy既有测试与两个窄helper；Tactical Badge/ArenaCollar以及商店SwapBrew/SurgePotion只转换冻结期望，实际生产catalog、Run、付款/回滚/RNG快照不改。三角色catalog只逆转#949明确12个JSON token，原完整a1dabc16历史哈希仍保留；逆变换字节已与#949真parent实核相等。原17项6通过11红、新4项1通过3红均保留；最终十个JS文件25/25通过，含现行class checkpoint与完整商店sale-draw负控。旧名回流、无关spawn gate、队列顺序、shuffle计数四个实际读取/执行变异均被正确断言拒绝。16个原始向量/oracle/锁文件与基线逐字相等，syntax通过；零生产Lua/data/art/tools变更、无新增顶层测试、未变阈值。独立评审、精确远端集成与最终同SHA Hosted/GIL/正式性能/设备验收仍待收口。

集成时复用已合 #1139 的实际 Merchant 夹具原字节，移除本片重复 Merchant 改动；商店原严格断言保留。其余已审名称桥接不变。

2026-11-29 Artifact intent 原7链夹具修复：基线 a55b1efa 原样 node --test tests/intent-artifact-preview.test.mjs 为首 Lua 3/4、JS exit1（:15 将 compact 文案当 detailed）。按已合 #1128/d8d313 的真实入口，support 现在先读 compact native powerTips、校验 actor/battle 身份并实际 dismiss，再调用既有 showStatus(1) 读取详细卡；原 Weak 抵挡、所有 Artifact charges、顺序、执行、回滚、RNG 断言保留。stock 另验证 compact 策略/负面效果并攻击4且无详细 Weak 文字。最终原 JS 同命令 7脚本共15组全部通过（约105s，原各脚本90s限制不改）；原生2负控分别只污染 compact copy.text 与详细 text.text、保持模型真值，均在真实 UI 断言失败。证据 latency-audit/intent-preview 的 baseline-red/full-chain-green/mutant-*.log 与 mutation-results.json，源只2 Lua夹具、无生产变更。等待独立源码复审和集成；Full Hosted、正式GIL/性能及设备验收仍待，未宣称发布通过。

2026-11-29 /root：继续按实际 Hosted Full 46229601798 的剩余业务回归红项收口，隔离 fix/v212-live-fixture-contracts。先核当前已批准的遗物单件翻页、角色准入、实际页面ready和事件组件依赖，再复现并修正旧测试输入；如发现真实产品缺陷单独先红后绿修复。保持所有原数据/RNG/失败恢复断言，和原Full/容量/性能预算。最终由不同子会话独审后按精确源合入，统一Full与最终GIL验收仍待进行。

2026-11-29 /root：live-fixture片7个既有测试/夹具按真实批准合同收口。#928遗物单件翻页两个profile与本地图标通过；#790 Camp使用ctx及真实Nodes.roomView，完整拷贝图、alias/cycle与升级预览只读断言保留；Geo首节点由真实OnUpdate完成；原生7个startup/update异常场景等待页面ready，exit场景先以真实confirm结束强制选牌。#902已有第28个地图用例的JS标记同步；#949仅迁移叙事archive lookup key，全文和每字段变异仍校验；#1091未完立绘保持备用背景。原样红日志保留，17个独特JS用例通过（relic1、lore4、map6、nodecopy1、nativefailure1含7Lua、Geo1含4workKey、character browser3），包含所有原业务与负控断言；原生辅助7/7另记不重复累加。未改生产、资源、原始oracle、预算或时间限制，所有LFS按原OID恢复。来源历史后继由history最终登记，待不同子会话独审和同SHA Hosted Full/Licenses/GIL/正式性能；不勾AC，发布BLOCKED。

native-fixture-boundaries 已重绑定真实 abd740ff：仅 5 个测试/夹具源码文件，原生模板 mock 显式补当前 schema；音频每次独立合法目录以到达原源漂移 guard；enemy-status 逐字继承 3b1e17bc，桌面 enter / 手机 down-up-click，@more 检剩余状态并用 HP 概览检全部；deck Fengari 改临时 Lua + 短 -e dofile，保留原变异、60s/2MiB。背景 helper 已完全继承 #1143 原字节，删除本地重复实现。实际 5 audio/art + 12 background candidate + 4 enemy + 29 deck + 2 上游背景 = 52/52；deck 原6变异仍全部杀死，Windows argv 边界诊断从34266–49623降到最大304 UTF16，29启动零超限、临时体零残留。原源/负控/中间失败与最终日志保存在 memory-capacity；非 Windows 实机结论。289→abd生产根逐字无变化，Task只CLI追加，独审最终身份待绑定；Hosted Full、最终同源有声 GIL/100Run/官方容量与设备实测仍待最终冻结，不声称已完成。

Figma map native spike 已实证收口：cfb35869 原入口在两场真实胜利后 scene.lua:37 红；原生trace确认 f3_l2 的真实available/visible/navigation=true，仅 #902/732a1740 已删除的 canControllerFocus 为nil。仅测试按 slots→roomFx 同owner与available、native hit可见查找，不改实验/生产实现。完整原JS入口1/1通过（29.37s，所有原30s子进程限制保留），原生完整scene通过；误选locked节点仍被实际Nodes.enter断言拒绝、隐藏available hit仍被目标断言拒绝。两场胜利、RNG快照、滚动/动画/viewport/每帧256写入与原控件预算断言逐字保留。证据 memory-capacity/map-fixture-*；独审后交根协调，最终Hosted/GIL100Run/官方容量/设备仍待最终源。

2026-11-29 latency_audit UI 夹具片：独立 base 2207592158fb3a3f73ad3af1622ad2c693dd8f0c，6 个现有 Lua 夹具无生产修改。原六 JS 21 项中 6 项失败已留原日志；当前完整原文件 21/21、无跳过/取消，6 组 native Lua 全过。Maw/Growth、Orb Walker、Transient、Jaw Worm、Nemesis 继续验证实际 compact 控件，同时从明确 showStatus 入口验证原 detailed 文字，全部规则/RNG/回滚向量保留。game_ui 通过原 OnUpdate 等待现行标题与选角发布，真实选择 Geo，保留双 OnStart/Neow/resize，按 5a972c737 shared pageReveal 合同验证淡出覆盖而非旧 prologue。两个 native UI 写入变异分别破坏 compact 与 detailed 可见文案，均被原目标断言拒绝。日志位于 latency-audit/ui-detail-fixtures；此处不宣称同最终 SHA Hosted/正式 GIL/设备已验，detail-latency 的合法卡片帮助冗余 full render 另立生产片修复，原零 full-render 断言保持。

2026-11-29 命名/标签查漏片：原5文件40项34过6红，按真实 #949/#796 有限预期更正后40项全过，原2个Prismatic随机数省略变异重新到达 boss/normal_act2 原计数断言；全部复杂度超限/缺测负控原封保留。Boss原源名红→前4组通过→#931标题红→原生7/7与JS当前入口1/1通过，原空池Circlet/缺定义原子拒绝和重启断言不删。独立注入错遭遇、额外RNG、池顺序三变异均拒绝，6个精确别名/24近似字符串/6当前名字边界通过。6固定向量/锁/oracle原字节保持，生产零变更。Boss两个历史例在最后标题更正前已过，最终标题字节交history按真实Git登记；不宣称最终Hosted Full、有声GIL、同包100Run或设备通过。全部AC和In Progress状态保持。

2026-11-29 并行复用：已实读 #1155/1392ddc0，cross-act 与 released-encounter-identities 两文件由其原样提供，本片删除重复修改并保留原红/三变异证据，最终在新基线上重绑。剩余命名片仅 Prismatic expected pool、Boss队列/标题、Angry图标、责任helper名单五代码文件和TASK；布局另片。

2026-11-29 再次复用已合后继：#1160/3c96e2ff 已按 #796 将Angry expected精确改为102044，本片删除该重复文件并原样继承；现余 Prismatic expected pool、Boss队列/标题、责任helper名单四代码+TASK。先前43项和原始负控证据保留，root独立37JS/Boss7已绿。后续4d629基线新增运行时恢复修复由root独审，最终同GIL100Run需实际覆盖，未以旧离线样本代替。

2026-11-29 布局数量片定向14/14通过，原重叠行/越界点击区两负控、真实4幕地图滚动与焦点检查保留。新增cardFocus恰移除49装饰控件，扣除此批准增量后旧61 hosts/2940 layout/2989 total断言不变，所有文本/输入/图标逐项同值及幂等检查保持。遗物栏严格12槽+previous/next，无额外未知控件；独立新增牌面与未知分页控件两变异均拒绝。生产未改；默认真实renderBar左箭头1px边界已向协调者报告并获授权另片修，不把本片14项通过当作该问题解决。最终Hosted/GIL、同包100Run和设备仍待验，TASK状态/AC不变。

v2.1.2 默认遗物翻页几何已收敛：真实 renderBar 的 previous 在第2/3页左缘 -641 越过1280画布 -640；仅将 ui_theme 的 layout.relicView.bar.origin[0] 从 -584 改为 -583，保留12槽、38步进及38×44触点，正式桌面/移动独立origin不变。新增原 relic_view_input 几何断言先红（默认1失败、正式1通过），修复后原输入/拥有遗物/布局3文件共10/10通过；实际默认/正式桌面/正式移动首中末9组均无越界或重叠，正式两profile与修前逐值相同。原生正例与回退坐标、缩小目标、扩画布、单挪箭头4个变异均按预期通过或拒绝；原触点、陈旧touch、末槽tray、地图HUD/点击带断言保留。最终源码基于 b7778be151d2c408a6285633952b3fd1ccb01d88；4d629到该基线 src/scripts/data 相同，证据在 memory-capacity/relic-paging-*。本记录仅说明本片离线验证，最终同SHA Hosted Full、正式有声GIL读回及同包100Run仍待完成，官方容量和设备实测保持待验。

2026-11-29 root 收口复核 #1169 b44daff932a2a63c15b34bfbe5c70172b0441340：实跑现行工程门禁，发现 camp 构造函数 >350 行、GameUI visibility callback complexity20>15、battle info 构造函数 >350 行。仅提取原 camp preview、battleActivation、powerAnchor 为同模块具名辅助函数；原计算、参数、顺序与 native 调用保留，三处 AST 对照通过。原 node-ui-materials 完整 1/1 及 native visibility failure/reentry、AUD01 cold route deck、camp rest provenance、relic camp 4/4 通过。card_layout/card_view 的基线工程问题由并行 card-help ownership 切片接续；本片不声称完整候选工程或 Hosted Full 通过。阈值、任务状态和 AC 未改，发布保持 BLOCKED，待独立复审及最终同 SHA 组合验证。

2026-11-29 card-help 接续 #1166/#1169：基于 b44daff932a2a63c15b34bfbe5c70172b0441340 保留真实 quality factory、Roots cacheKey/managed/live-root、分档 geometry、handPaint 与遮挡退休；复用现有 selectionCurrent 鉴权，普通当前 help 仅凭同 info/Run/Battle/turn/UID 获局部刷新权限，native 读写失效显式 obsolete 退出。旧 press 先消费，新 touch82 可接管而旧81尾事件不关闭新 reader；合法当前 owner 的牌面失效仍完整重绘。7生产358 changed lines，原 writer 同模块提取后构造器345行，原函数AST对照记录。b44同入口6项先红；当前原零full断言与default14/official19/真实A-B-C15场景、4个guard变异完整JS 6/6通过，原AUD02/AUD04及手牌几何/焦点/运动/help/hit原生7/7通过，上游quality-native/slots 4/4。原card_body_focus.lua未改，在实际quality/tips/native pages原样texlua和Fengari13.64秒通过（原30秒上限，含全部五种释放/变更face fallback/耗尽touch断言）。check:syntax及release-text1334通过；完整engineering待root同scope3组合，original official JS仍被旧静态48提示框前置断言挡住，已登记下一独立tests-only适配，不拿scratch重放冒充该JS通过。证据 latency-audit/card-help/quality；原e558冻结证据保留且不覆盖#1169。最终同SHA Hosted Full、GIL/容量、100Run与设备仍待完成，任务状态/AC不变。

card-help 已组合实际 #1172/d64de93b；冻结9个行为文件逐SHA未变，TASK保留全部上游记录并经CLI追加。组合原生 default/A普通help、B移动关闭重入及原 card_body_focus 全正文4/4通过，精确 d64→f9aa58bd 质量棘轮7 Lua/0新增违规通过。候选完整engineering仍真实失败：370模块/2061边/7067测量后，未改动的 abyss_node_ui_shop.lua:142 ctx.paintShop 复杂度18>15；该文件与b44逐字相同，root另片接续。本片不声称候选全部门禁通过，保留原48静态提示框JS前置红供后继夹具适配。

2026-11-29 性能计量收口：默认 production Host 仅原两次实际启动，候选专有路线冷/暖检查移到显式 --quality-route-diagnostic 的独立 VM，并由普通 production.mjs 单独运行且不加入三组样本；原14核心阶段/8二幕阶段及原所有业务断言不改。修正 deckWarmFrames 被 routeWarm 覆盖，归还战斗重开值；退役断言改读夹具所有权树，去掉候选专有审计 GetChild/GetChildren 对 nativeCalls 的污染。新增实际 Host 启动次数守卫；原b44实测3个Host，修复默认2/诊断3，额外Host负控拒绝；缺路径/错flag负控拒绝；原资源比较8测试通过。原生全部实际路线断言通过，768MiB Fengari 默认/独立诊断通过。完整普通production已完成3样本+独立route，但原sts_ui_closeout:107仍红；追到旧F.fixture未接新qualityFactory导致进入战斗时card_skin portraits=nil，归独立tests-only前提接续，原断言不删。该片不声称最终性能/完整production PASS；正式同包6档配对及设备仍BLOCKED。

2026-11-29 最末UI门槛：从 ctx.paintShop 原位置提取同闭包 paintPrompt，原if整段与之前全部语句AST逐值相等；不改提示内容、原生调用顺序或门槛。实际完整 engineering 在#1173合成源码+此片通过：370模块、7068/7068测量、2061依赖边、2428职责测量，原2条历史warning不变。原生shop_entry/shop_selection/AUD08商店退役全部通过，真实refined node-ui-materials原完整1/1通过。status_help原第5项读取已隐藏旧tag/name1导致b44与前片同红；该项改读既有紧凑可见powerTip，保留易伤/只读不授予状态断言，并增+50%、同UID及旧框确为隐藏校验；其余7项逐字不改，原8项 texlua及Fengari13.5秒通过。此片无新增布局/业务功能。最终容量修复、Hosted/同包GIL/正式性能/设备门禁仍待同SHA，发布BLOCKED。

v2.1.2 正式 Full 46243646506 新暴露 native-page-lifecycle 单元 owner 缺当前 View 必需的 deckUI/retireSupersededActors 端口；仅补闭合 deck 与无旧投影端口，逆替换证明原测试全文其余字节相同，原断言/错误身份/重入/只读校验/时限均未改。12 单元原6红→12绿，完整19入口默认 Node 19/19（8.67秒，含真实构建标志与实际 Warcry Host）；244 LFS 输入按已核验 oid 物化并恢复。仅测试修复，生产0行；待独立评审。最终容量、Hosted/GIL/正式性能与设备仍待验，Task状态及AC不变。

v2.1.2 当前 quality 原生夹具已组合 #1176/9764，生产0行。显式opt-in按实际候选模板id/name接质量、标题、提示、遗物、奖励和节点材料，原已提供port保持；动态power tips读取真实copy/尺寸/位置，旧48静态构型及实际模板逐字段等值断言保留。字体目录先进入seed42真实商店并完成merchant/timeline后使用已创建卡面，368卡/2944版本/9568检查全部保留。原6个refined+1个非refined入口组合7/7（96.226秒，单Lua原30秒限制），当前STS closeout native/Fengari完整通过；默认原详细提示2/2、原native合同5/5、syntax/release-text1334与M1-M4变异通过。6份Lua原215个assert按顺序全保留，official测试正文逐字相同；实际copy错误/1x1几何/错绑定3负控被原断言拒绝。root预审指出native adapter强索引可能留动态parent，真实149节点房间模板销毁后先证父残留，再仅将order/parents变弱键，原生GC父/子全回收；Fengari弱表限制不作生产泄漏结论。两张素材按已核SHA物化后恢复原LFS指针，当前默认调用和STS_UI_BASELINE分支保持；等待独审/实际集成与最终Hosted、同GIL容量及正式性能/设备验收，不冒称发布PASS。

2026-11-29 hotfix/v2.1.2 Potion 完整图流兼容收口：原冻结 2ad07111 与真实 extraction after 11042528 的 333→334 Lua 全库存逐项核对 Git；after 保留真实4项源码差分（含同期 catalog 拆分），不拼混合 revision、不过滤或重命名 graph 字段。原图/字节/日志/RNG/队列/身份/回滚断言完整保留；新增 raw current 全契约31图流入口，3个当前语义 mutant 和3个冷加载/双向 slot 替换入口保持原样。默认 Node 原完整测试11/11、54.02秒，子VM原1024MiB/30秒限制未改。独立短分支 fix/v212-potion-graph，源码0生产变更；独立评审与PR交付待验，发布仍BLOCKED，TASK-100状态及AC不变。

Potion 补强：当前31个未过滤完整图hash、字节数、对象定义数及日志固定为既有原始失败回放的当前侧，运行时不从候选重生成期望；全部358处字符串差分逐项对应#906/#939/#949真实Git hunk，共11类批准名称/标点。与真实11042528历史pair分开验证，当前路径仍读取全部370份原始Lua。最终原完整11项默认Node再次全绿（55.75秒），原VM 1024MiB/30秒不变，生产源码和数据不变。

2026-11-29 history 片继续核完整 Full 范围：补齐 f635 Hosted 日志后共 202 个失败 JS 文件，独立查漏分出 108 个历史或混合入口归本片；原 99 通过仅局部来源验收，不代表 Full 恢复。已完整验证 core 四项、GameUI 原 16 项加实际 current360 retirement 共 17 项；原 Git/hash/读取数/所有拒绝与文件退休边界均保留。最终生成器和 current/source 绑定待实际组合 SHA 冻结后独审；本任务 AC 与发布待验状态不变。

2026-11-29 history 片冻结前补证：原98fef三来源入口以真实Git99资源闭包在隔离默认FS执行，完整10/10默认Node通过；原helper guard、原hash与负控保留。#949/55d639唯一action admission和rare公开slot名称精确接续，原89字段/10策略变异保留并加2别名负控，两原文件完整17/17默认Node通过。root实施integration完整49/49默认Node通过且525 helper前后SHA一致；Seven25/25默认Node保留全部原正文与负控。覆盖表明确109历史/混合入口仍含尚未完整重跑项及Potion当前图差异，局部通过不等于Full；先绑定9764真实370Lua+config及完整906JS/1450Lua发现交独立评审，再由协调者跑诊断Full，后续生产组合仍需最终同SHA Full/Licenses/GIL，AC保持待验。

2026-11-29 历史验证来源收口片（目标 hotfix/v2.1.2，固定实际源码 96a5a53ff1e6f58f97029effff8faaca34840112）：

来源生成器从真实 Git 对象重建 707 份完整历史输入，保留原 352 份 runtime receipt 的固定 8c8d8f32… 身份；当前准入覆盖实际 370 Lua + architecture 共 371 路径，发现、raw reader、模块根一致，入口/出口双摘要鲜验，无跨调用授权缓存。67 份自身接线以完整 before/after 身份登记；所有原库存、业务 oracle、漂移/缺失负控和原超时保留。历史来源包 4,202,527 bytes，SHA-256 50e582430985b738585ec5690b442affb29b27cfda40ecd5c11e03acde012186；可运行 tests/helpers/v212-historical-source.generate.py --check 独立从 Git 重建核对。

沿用 docs/CI.md 已存在的 Owner 政策：仅把重复旧菜单预测准入明确固定为 dd410 的 895 JS / 1439 Lua 历史检查点，保留原 30/20 数字、60 秒预留与全部断言；当前 raw Full 继续使用完整实际 906 JS / 1450 Lua、18/16 分片和 45/30 物理 guard，live 预测只作诊断。新容量来源接续先验原始五个 owner；refined 当前完整 14 项与 legacy 原 13 项分域，旧单项、全旧、混搭及第二次读漂移仍拒绝，纯 legacy 不要求新 preview companion。

原完整默认命令 node --test --test-concurrency=1 --test-reporter=tap tests/ci-complete-calibration.test.mjs tests/ci-posix-shards.test.mjs tests/ci-summary-runners.test.mjs tests/ci-windows-shards.test.mjs：106/106、0 fail、0 skip、0 cancel，Node 183.759 s / wall 184.331 s，NODE_OPTIONS 未设置、原 heap limit 2348810240，992 输入前后 SHA 完全一致。原日志 SHA-256 ac29f98a45845407f9ea7bca6591dc95cb08da487f7c14f3c5aa2f2b51f0dcc1。此前 100/106 和 6/4/2 个首错的日志全部保留；只用于枚举 receipt 输入差异的诊断副本不计作通过，原断言正文未改。

独立 reviewer 已复验默认 core 5、integration 历史/current 2、GameUI 当前/退休 2；最终包另独立复验 capacity/refined 原 5 项与 generator --check，448 输入前后一致，并从 Git 核新增 25 行及两个当前 cohort 的端点。integration 与 Seven 测试接线由另一实施者完成，整片交未实施本片的 reviewer 绑定最终提交身份。旧 4 GiB 诊断与默认 Node、Hosted 结果分开记录。

本片仅测试/历史验证辅助文件，生产改动为零。204 个已观察失败文件库存中的未完整复跑入口继续列入覆盖表，局部绿不代表 Hosted Full；合入后先执行诊断 Full，后续生产片合成后再按实际 Git 重绑当前库存，并取得同 SHA Full/Licenses/GIL。AC2/AC3 不提前勾选，master 不发布。
<!-- SECTION:NOTES:END -->

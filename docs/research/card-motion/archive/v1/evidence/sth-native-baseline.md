# STH 卡牌动作：现行原生入口和成本证据

**证据边界：**本记录是 STH 源码、已有官方布局映射及本地离线 Host 验证，不是 STS1 视频或真机证据。固定检视 [develop `32a15219`](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/32a15219aecd145c59cb1b2fcf477e5556766e5d) 与 [hotfix `33c8af02`](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/33c8af0257ef2a6c2a72b41e6bc52a88c812da63)。两条线上池布局一致，部分运行时分拆不同，接入前重新锁定实施目标。文中 `319009d5` 是前作记录的 **aeubanks/sts** 源码镜像提交，不是 STH 提交。

## 先复用的资产与现况

- 前作：[技能反馈、只读采样和投射/接触分离](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/docs/research/battle-life-effects.md)、[卡流迁移、十槽、已见洗牌帧辨识](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/docs/research/battle-life-cards.md)、[平台负载与正式验收](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/docs/PLATFORM_LOAD.md)。
- [`abyss_battle_card_view.lua`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_battle_card_view.lua#L112) 拥有完整手牌的 UID 姿态插值、粘滞浮层和真实起点。新到手首先看上次 UID 归属，洗牌恰好发生在两次绘制之间时读新 `reshuffle` 的真实中间 frame；直接回手不假装先洗牌。保留这条完整卡路线，不为拖尾再复制一套业务手牌。
- [`abyss_card_flow.lua`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_card_flow.lua#L19) 只读 hand/draw/discard/exhaust 的已提交 UID 差分。归堆使用 10 个固定 mini-card 槽，多余转场入表现等待；同 UID 同时最多一条原生轨迹。能力生效、保留、销毁/自动清理不误标成消耗。归堆尾段不是动作门；槽在抵达后回收。现行 hotfix 数值：弃牌错峰 50 ms/张、终角 −120°、终缩放 0.06；核心 `T.slow` 350 ms。消耗 250 ms 抬升蓄势、900 ms 焦蚀、200 ms 飞入消耗图标，共 1350 ms；用现有 `art` 的 sparkle，不等于原版多粒子。上述是 **STH** 参数，不拿来冒充 STS1。
- [`abyss_feedback.lua:512–517`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_feedback.lua#L512) 将上一显示帧与下一已提交帧交给卡流，然后以 `update(0)` 在同一可见接触点交接出牌卡及尾段，不再执行命令。[`OnUpdate(dt)`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_ui.lua#L415) 经 UI 生命周期确认当前代/画质切换状态后进入战斗更新。不要新增 Timer/协程/Tween 回调，不在逻辑提交前显示成功结果，不让视觉完成再执行或回滚领域结果。
- [Theme 的基础慢速与 hit-stop](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/data/presentation/ui_theme.json#L465)：hit-stop 一般 50 ms、重击 100 ms，属独立 VFX 时钟，不等于规则暂停；`fastMode` 为独立设置（卡流更新倍率 2×）。[`abyss_visual_quality.lua:3–4`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_visual_quality.lua#L3) 是 PC 均衡 A / 性能 B、移动均衡 B / 性能 C，共三档组合。建议按现有档位只减装饰，不能改变目标、状态或结算顺序。

## 池审计

| 口径 | 已确认 | 未确认 |
|---|---|---|
| 固定 mini-card | [`scripts/ui-layout.mjs:418–436`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/scripts/ui-layout.mjs#L418) 的 `feedback` 有 15 个直接子控件：sweep、playedCard、10 个 cardTrail、deathShade、bannerPlate、banner。每个 cardTrail 是容器+板+图+字，10 槽合计 **40 控件**，与「10 粒子」不是同一口径。 | 全场活跃/分配峰值、实际写入成本、官方设备帧率。 |
| 敌意图颗粒 | [`abyss_monster_intent_particle_view.lua:197–210`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_monster_intent_particle_view.lua#L197) 是每 actor 的 `intentVfxBehind` / `intentVfxAfter` 动态 surface pool；[模型](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/src/lua/abyss_monster_intent_particles.lua#L1) 自述无任意 effect cap。 | 未证明这些层与战斗卡流共用一个 28 节点分配器。 |
| 原型 28/12 | **设计约束而非生产证据。** 卡流装饰可借上限为 `min(档位卡流配额, 12, max(0, 28 − 真实其他占用))`，把背景占用做成原型的压力输入。 | 现有聚合分配器、其实际峰值及空闲额度尚未获证；**不准另建 12 节点池**。接入前必须找到或改造既有统一所有者，核实 28 对所有应计粒子生效；未完成之前装饰默认不接入。 |
| 单控件映射 | [UI theme](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/data/presentation/ui_theme.json#L567) 矩形 100001，[`ui-layout.mjs:383`](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/33c8af0257ef2a6c2a72b41e6bc52a88c812da63/scripts/ui-layout.mjs#L383) 使用三角 100003 + Z 旋转。轨迹用曲线算位置，渲染不描曲线；Canvas 每矩形/三角是一图元。 | 不把 Canvas 描边/渐变/混合/模糊/Png 当作原生等价；不把节点、GIL 或 JSON 字节推成官方 MB。 |

正式门限：直接子控件 ≤60、关卡内部预警 16 MB、平台关卡上限 20 MB（服务端存档独立 3 MB）；真实同构建以编辑器与负载报告为准。仅更换样本/复用目标池的「新增图元 0」是**方案目标**，非实施数据。

## Dot B 共验

1. 同一真实出牌：记录 `domainCommit`、`visibleContact`、`hitStopEnd`、`tailRelease`，连同 UID、generation、粒子占用和降级原因。接触与数值反馈顺序不动；hit-stop 仅冻结规定的演员视觉，不冻结卡流全局计时或真实 UI。
2. 普通/重击、群攻、多段、多张抽牌、弃牌追洗牌并叠消耗；人为用满 28，仅丢装饰采样，必须保留卡实体两个端点、移动语义与堆计数。相同 UID 优先串行；不能把同一 UID 的旧轨迹覆盖新归属。
3. 并行调度固定优先级，永远不窃取其他代持有的控件。若没有空闲，抑制新装饰；控件基础终态、提交、伤害和消费都不等待视觉槽。画质/性能与输入互不代替。
4. 换战、取消、死亡/退出、画质换代及低帧长 dt：清理上一代姿态/尾迹，拒绝旧回收导致的新控件隐藏；离线测试验证最后帧零悬挂。再在同候选 PC/手机记录峰值和首次呈现，实测之前标未验证。

## 现有回归的交叉核对

本地离线仅跑已有 v2.2.0 工作树 `98c9dc9a`（不是上面热修的同 SHA 运行），没有改生产文件。标准入口 `node scripts/test-lua.mjs tests/lua/<file>.lua`：

- `card_flow.lua` 退出 0：25 条移动 → 10 固定槽、15 等待；同 UID 两个归属动作不并发；取消后十槽全隐藏。注意「占槽」不等于「已显示」：弃牌负 age 错峰期间可占槽但保持隐藏。
- `card_flow_feedback.lua` 5 组退出 0：真实 Combat 出牌 → 弃牌、消耗、能力；轮末弃牌→洗牌仍保持完整提交的状态/事件/RNG；宽屏端点对齐三个堆。每张的归堆起点与可见接触点一致，回调一次。
- `battle_draw_motion.lua` 5/5：右侧弃牌真实洗回后从左侧抽牌堆起动；直接弃牌/消耗回手保留实际来源；开场抽牌与未知生成 UID 不混同；真实牌命令与完整已提交反馈均覆盖。

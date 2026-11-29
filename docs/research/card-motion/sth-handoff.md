# STH 生成流转与反馈预算的实现交接

**固定源码截面，不是 Host 或真机通过记录。** 基线 `effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f`。本页描述现有行为和验收夹具；不改生产逻辑，原版证据仍见 [生成与回收](generation.md)。

## 当前两处呈现缺口

- [迷你卡流转 sync](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_card_flow.lua#L75-L89) 取上一份堆位或当前出牌记录作为来源。全新 UID 直接到了弃牌堆，没有旧位置，也不在正在出牌表中；**这条常规管线不会为它排迷你牌飞行**，不能仅调弃牌速度修出此效果。
- [手牌姿态 handPose](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_battle_card_view.lua#L317-L337) 为陌生 UID 先用最终手牌目标。只有上一堆已知或开场手牌路径才改为从堆进入。因此，战斗中段新生成、无上一堆记录的牌，按这条几何路径直接出现在手牌座位；不把同帧其它提示或开场动画当作生成起飞。
- [表现帧接驳](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_feedback.lua#L525-L535) 把前/后快照和种类交给 CardFlow；[事件帧](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_events.lua#L32-L59) 拷贝四堆内每张牌的记录（含 UID），事件详情与快照并存。不能从事件种类或卡名直接猜 UID；不用一个新的牌状态所有者。

## 首选实测入口：White Noise

使用 [White Noise 创建/提交入口](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_defect_final_cards.lua#L226-L235) 和 [toHand 容量分流](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_card_actions.lua#L105-L108)：先得到新实例，动作按当前手牌容量分流，再发 `cards_created`。detail 有 `source/cardId/amount/pile`，没有 UID。对于此处已知源动作且仅一张的提交，按目标堆前后 UID 差集取候选，排除前快照其它堆中已出现的 UID，再核对唯一性、卡种、数量，唯一时才绑定表现。若同一边界混入无法区分的创建、记录缺失或匹配不唯一，不猜发牌轨迹；尚无可靠事件的入口保留现有显示。

| 夹具 | 预期并须记录 |
| --- | --- |
| 正常入口，生成 action 执行时仅剩一格 | 从真实命令取得提交前帧、新事件与提交后帧；恰有 1 个全新 UID 在手，弃堆不增，其他旧实例不动。原型演示近程入手，不借抽堆起点。 |
| 同一效果执行时已满 | 恰有 1 个新 UID 直接入弃，手不短暂超过上限。分别记录规则提交及画面落点，不能到达后才更新真实牌堆。不把该例当 Blade Dance+ 原片证明。 |
| 怎样搭满手 | 启动 White Noise 时原牌可能离手空出一格；用合法前置效果填上，或先用已有动作级夹具稳定预置。无论走哪条，记录执行前真实手牌数和同一事件内目的地。若只跑动作夹具，单列且不冒充用户正常入口。 |
| 负控：开局、断线恢复/重建画面、跨战、从别堆回手、重复渲染同一帧 | 不触发「新生成」演出；不要求消掉现有正常入场或回收动画。不改真实堆、卡、规则 RNG 和事件顺序。 |
| 多生成：两去向、池满、无法唯一配对 | 分别校验目标归属与计数；共享资源不足只降装饰，不改变生成数。没有可证明的 UID 归因则只保留既有显示，不能凭一帧新增猜动效。 |

不要把 White Noise 的专用事件推广到所有 Shiv。[升级 Shiv 辅助函数](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_silent_potions.lua#L11-L17) 本身不发该事件，[potionShivs 处理器](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_silent_final_cards.lua#L209-L213) 也仅委托；落地前从上游命令与事件帧独立确认边界。不得把另一次重连产生的陌生 UID 歪定性为创建。

## 预算和重叠

[基础布局](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/scripts/ui-layout.mjs#L418-L432) 的十个固定 `cardTrail` 一项是宿主 + plate/art/text 三子控件，**40 条 authored 控件记录**。只统计这个区块的基础布局；不等于正式 profile 合成后的净增、当前可见 40 个、特效池占 40 或 GIL 字节。独立预算报告要同时列：编写的控件记录、精确 candidate 的实际分配、同时可见迷你卡槽、逐帧共享池活跃节点（全屏 ≤28、Dot C 暂 ≤12）、以及读回 GIL 增量。

[现有反馈时钟](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/effe75ae2a1dda5d1b2df27b6ba3a56c4c4cfe3f/src/lua/abyss_feedback.lua#L695-L707) 在每次正常反馈 update 中先用 dt 更新已存在卡尾，再判断是否推进播放队列。**队列等待还没结束，不等于卡尾冻结**；这是源码顺序，不是所有全局暂停入口都继续跑。组合夹具应先实地产生一条归堆尾，再让 Dot B 带明确命中等待并占共享资源；采样多个小 dt，记录队列步骤/命中时间、卡尾 age/可见性、池占用与真实业务快照。裁减只动装饰；同时测普通/快速档、尾段完结、0 占用与满占用，并把全局暂停单测。尚未执行该 Host/原生夹具。

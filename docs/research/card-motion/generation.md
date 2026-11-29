# 生成、复制、回收与自动出牌

## 生成与消耗回收不可共用分流

| 入口（源码） | 规则提交 | 画面边界与 STH 回归 |
| --- | --- | --- |
| **Blade Dance+** → [BladeDance.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/green/BladeDance.java#L19-L35) → [MakeTempCardInHandAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/MakeTempCardInHandAction.java#L59-L76) | 生成四张。以生成 action 真正执行时的手牌数计；当时为 9，先把 1 张加入手牌，再把 3 张加入弃牌；全满是 0+4、剩余至少四空位是 4+0。这些是源码分流，不是本表都已录像。 | [MakeTempCardInHandAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/MakeTempCardInHandAction.java#L120-L123) 和 [MakeTempCardInHandAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/MakeTempCardInHandAction.java#L164-L176) 对该四张路径分别创建预览。含随机展示位置，STH 不借玩法 RNG 复刻。测试 4+0、1+3、0+4，按每个实例与真实归属断言。 |
| 生成进手牌：[ShowCardAndAddToHandEffect.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ShowCardAndAddToHandEffect.java#L23-L69) | 源码原版在效果构造时已入手，并执行相应钩子；0.8 s 是效果对象时长，不能当等它结束才可归牌。生成动作另请求 0.8 s 等待，[WaitAction](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/utility/WaitAction.java#L11-L20) 在 Fast 模式把该等待钳至 0.1 s；不能把规则等待与同长度的对象寿命当一个参数。 | 不移植原版构造器写状态。STH 先由领域完成才给纯样式事件。 |
| 生成溢出：[ShowCardAndAddToDiscardEffect.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ShowCardAndAddToDiscardEffect.java#L22-L47)、[ShowCardAndAddToDiscardEffect.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ShowCardAndAddToDiscardEffect.java#L85-L93) | Blade Dance+ 四张路径经三参数重载：实际对象 `srcCard` 立即进弃牌堆，另一份复制体画预览；效果约 1.5 s 后才请求 `visualOnly=true` 的归堆表现，不二次入堆。 | 有 poof 和预览；不承诺真有长尾。该重载的展示体不在弃堆，且 [Soul.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L176-L193) 及 [isCarryingCard](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L234-L245) 依据弃堆对象判持续更新。请求 Soul 不等于实际长弧，待原片。测试堆计数先动；同一请求内可同时有进手、去弃，不将模拟图样写成真实证据。 |
| **Exhume**：[ExhumeAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/ExhumeAction.java#L33-L105) | 开始若手牌 10 张就拒绝；无目标也退出，Exhume 不选自身同卡种。单张可直接把消耗堆对象放回手；多张走格选，确认后取原对象、刷新布局。分支可临时过滤 Exhume 再归还。网格恢复处不见第二个满手判断；[Exhume+](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/red/Exhume.java#L23-L33) 只降该牌费用，不升级回收牌。不是生成新牌溢出。 | 待实测真实从消耗堆到手的具体轨迹、有无留尾。原先消耗过的视觉状态复原，不回放第二次烧卡。验足手、单回、多选、无合法目标。 |

## 复制和回收的对象身份

- [DualWieldAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/DualWieldAction.java#L35-L88)：一个可复制目标时原件保留，排 N 次属性等价副本生成。选择分支由 [HandCardSelectScreen.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/screens/select/HandCardSelectScreen.java#L370-L380) 将选中原牌移出，然后排一个属性等价替身及 N 个副本；不能假定两个分支都保留原对象。非可复制牌会暂移、随后归还。[AbstractCard.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/AbstractCard.java#L804-L833) 的属性等价副本与显式同 UUID 对象是不同入口，不等于 STH 两套身份数值。纯表现只用已经提交的变更资料，确认选中的牌回手究竟是原件还是新对象，再确定是否播生成。
- 未在原片中确认上述复制/Exhume 的 UI 时序，不为这两支填造轨迹、硬编码时长或宣称原版一定会有长拖尾。

## 自动出牌不等于从手牌打出

[PlayTopCardAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/PlayTopCardAction.java#L20-L61) 是静态六标签过滤外的 **WAIT** 支路。两堆都空时无移动；只空抽堆时把洗牌排在重试前；否则同一牌从抽堆离开，原 Soul 停止，经 limbo 从屏幕下方缩放到实际出牌区域再队列出牌，普通/Fast 的前置等待分别请求 0.5/0.2 s（Fast 经 WaitAction 实际 0.1 s）；由于 [队首插入](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/GameActionManager.java#L128-L132)，等待、退出 limbo、排队的执行顺序与文本顺序相反。等待不是飞行时长。[Havoc.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/red/Havoc.java#L23-L26) 请求一次强制消耗，[MayhemPower.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/powers/MayhemPower.java#L36-L44) 不强制；「不强制」不保证实际不会消耗，还是由牌与结算决定。[不可出牌的自动队列](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/GameActionManager.java#L274-L291) 不重试或假装命中。待分别取原片锚点；STH 不让动画推进规则、不把强制消耗表现先于实际合法结果。

## 命中星只交给正确通道

- [Carnage.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/red/Carnage.java#L32-L45) 两模式都把 5 个目标星排在伤害动作之前，普通模式给前面的重击表现 400 ms 的传参，快速模式走另一重载；仅从队列不能推出星出现在伤害数字前几帧。
- [WallopAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/watcher/WallopAction.java#L28-L47) 先结算实际伤害，正伤害且有目标 hitbox 才排星；该尾随动作还受战后队列清理影响。[WallopEffect.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/WallopEffect.java#L17-L31) 按伤害量生成、源码上限 50。[StarBounceEffect.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/StarBounceEffect.java#L28-L56) 有速度方向旋转、落点反弹和约 500–1000 ms 生命时间；与 Just Lucky 硬币的原地留星不是同一运动模型。
- 只记录源码，未获得可独立复跑的 Carnage 或 Wallop 播放帧。该目标端星应与 Dot B 的命中表现、卡体和尾迹共用调度，既不抄 50 枚也不因这个研究修改伤害或与命中停顿抢顺序。

原型降级建议（STH 设计，不是原版证据）：先保留真实入手/溢出目的地和卡体，再给每个当下可见目的地保证一个提示，最后才分配额外烟、星或更密的拖尾。表现租约绝不反向占用手牌槽，不能重试真实生成。

# 主动弃牌与回牌 · 固定源码复核

此页只说明固定社区镜像中的规则和表现入口。运行时帧证据单列，不从调用顺序臆造轨迹或时长。

## 弃牌：手动钩子不等于手点控件

- [DiscardAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/DiscardAction.java#L40-L91)：非回合末全弃、随机弃与确认选弃都可能调用 `triggerOnManualDiscard`。[DiscardAtEndOfTurnAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/DiscardAtEndOfTurnAction.java#L25-L44) 会先暂存保留/自身保留牌；Runic Pyramid 与 Equilibrium 阻止一般轮末弃牌；正常轮末按整个剩余手牌数量构造 `endTurn=true`，走全弃路径且不触发上述钩子。这不是所有传入 `endTurn=true` 但参数任意的调用保证。
- [Reflex.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/green/Reflex.java#L19-L46) 不可主动打出，被手动弃才另排抽 2（升级 3）。[DaggerThrow.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/green/DaggerThrow.java#L29-L36) 先抽 1 后选择弃 1；若选 Reflex，观察上应区分前置抽 1 与其另排的后置抽 2/3。[CalculatedGambleAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/CalculatedGambleAction.java#L25-L37) 的非轮末全弃证明没有手点也能走该钩子。普通轮末弃和 [ScryAction](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/utility/ScryAction.java#L56-L64) 选弃不因目标同为弃堆而自动触发 Reflex。
- 表现不对「弃牌」统一附加额外折返或星。真有钩子引发抽牌时是两个业务事件、两条视觉通道；保留牌不跑普通弃堆槽。

## 回牌：规则分支可异，视觉锚点可同

| 案例 | 规则和源码 | 表现边界 |
| --- | --- | --- |
| Rebound | [ReboundPower.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/powers/ReboundPower.java#L39-L49) 跳过施加它的那次，影响后续非能力牌；[UseCardAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/utility/UseCardAction.java#L107-L126) 在对应结算路径优先放牌顶 | 不把打出的 Rebound 作被回收的那张 |
| Tantrum | [Tantrum.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/purple/Tantrum.java#L23-L36) 设置随机回抽；[CardGroup.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/CardGroup.java#L438-L455) 随机插入这一张，不洗整堆 | 放牌顶和随机插入都经 [Soul.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L105-L124)，当前牌位和同一左下视觉终点；不能擅自加一套洗牌风暴 |
| Headbutt | [DiscardPileToTopOfDeckAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/DiscardPileToTopOfDeckAction.java#L28-L56) 从弃牌堆取目标牌，一张时直取，多张时选牌 | 飞的是被选的弃堆牌，不是这次打出的 Headbutt |
| Flurry of Blows / Weave | [ChangeStanceAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/watcher/ChangeStanceAction.java#L31-L60) 实际换姿态时检查弃牌堆；[FlurryOfBlows.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/purple/FlurryOfBlows.java#L29-L39) 和 [Weave.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/purple/Weave.java#L28-L39) 借 [DiscardToHandAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/utility/DiscardToHandAction.java#L22-L36)，仍在弃堆且手牌未满时取同一对象入手 | 不是 UseCardAction 的 `returnToHand` flag。两条路线不混测，消耗回手和复制另外列项 |
| 直接回手 flag | [UseCardAction.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/utility/UseCardAction.java#L110-L126) 有入口；[CardGroup.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/CardGroup.java#L861-L873) 把起点重设到抽牌堆锚点、缩放从 0.12 到目标 0.75 后重排手牌 | 现已定位该 flag 的样例来自废弃卡；不能说现役 Flurry/Weave 走这里，也不据此硬写“从中央直接折返” |

这些用例分别用于实现验收：对每张牌以命令提交记录验证真实源/目的地，对动画另核渲染首末帧。尤其是先判断牌实例和归属，再选择表现轨道，不以「一张飞左边」判断随机、置顶、置底或洗牌已经发生。

原片交叉检查：Setup+、Tantrum+ 与 Flurry+ 均见 [原片时间轴](frames.md)。置顶和单牌回抽有同向堆尾，Flurry 回手并没有把同片 Inner Peace 的弃牌紫弧倒放。录像和源码不能相互替代。

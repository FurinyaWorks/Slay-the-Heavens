# Normal / Fast 与边界动作验收

**源码核实；尚无明确标记 Normal/Fast 的成对原片或 STH 真机结果。** 原版参数、可见影片和 STH 原型速度开关须分列。

## 找到四个不同的时钟

| 现象 | 原版固定镜像参数 | 复测记录 |
| --- | --- | --- |
| 普通牌归弃 | [Soul 路径](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L73-L102) 初速度 Normal 1–4 倍基值、Fast 4–6 倍；[共有初始化](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L159-L169) 的旋转倍率分别为 1–2 与 4–6，兜底 1500 / 500 ms。 | `launch/visibleArrival/pileCommit` 分开；不是固定飞行 1500/500 ms，阈值抵达也可结束。 |
| 洗牌 | 同上，初速度 Normal 2–5/Fast 8–12、仍保留源码 0–120 ms 的随机起动错峰。 | 记录每张开始和全批首尾，不把一个速度倍数适用到所有路线。 |
| 已发拖尾 | [发射](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L288-L324) 按真帧步长计时，间隔变量 15 ms，实际受帧率、曲线样本和主体停止影响；[单段](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/CardTrailEffect.java#L33-L55) 源码对象寿命 500 ms，未随 Fast 成倍压缩。 | 记录最后发光和最后可见尾段；尾段寿命不等于肉眼可见时间，不能把 15 ms 当固定采样帧。 |
| 消耗牌、烟、晚余烬 | [消耗控制器](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ExhaustCardEffect.java#L20-L43) 1000 ms，无自身 Fast 分支，约 300 ms 后若该牌还没回手才能置淡出；尾端还会重置对象属性。[烟](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/ExhaustBlurEffect.java#L26-L45) 源码范围 600–1400 ms；[余烬](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/ExhaustEmberEffect.java#L27-L48) 寿命为 0.6–1.4 秒采样值平方，360–1960 ms。 | 记录卡面首个淡出、烟最重/尾端、最后可辨火星。不能保证最大寿命火星总能看见，不按源码数量扩原生池。用「同对象已回手，旧烟仍在」测试，不能由旧烟把新手牌藏掉。 |

**STH 现状不同：** [当前 CardFlow](https://github.com/FurinyaDev/Slay-the-Heavens-Fork-A/blob/3a9b0deb817eb37e397d4b78707a3b542c66ba3b/src/lua/abyss_card_flow.lua#L171-L199) 对每条已排 mini 卡流通用 `dt*(fast ? 2 : 1)`，包括消耗的原地段和随后飞段。这是项目当前行为，不是原版对齐。接续 [STH 重叠用例](sth-handoff.md) 时，要求同一候选用可证明的模式设置分别测（同路径、屏幕比例、固定配置，变化只在模式）；不靠录像 2× 播放或插帧伪造 Fast。原型慢放/逐帧是观察工具，不是原版设置。对照记录应明确时间单位、帧 PTS、同对象是否已回手，以及量的是队列、卡体、已发尾段还是烟/余烬。

## 两种额外生成与同牌闪光

- [Wild Strike](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/red/WildStrike.java#L29-L35) 生成 Wound 进入抽牌堆随机位，[Power Through](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/red/PowerThrough.java#L26-L32) 生成同一种 Wound 走手牌和满手分流。[抽堆生成](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/MakeTempCardInDrawPileAction.java#L44-L63) 的阈值是**本次请求的数量**，不是当前抽堆到六张：少于 6 的显式位置构造把所画的复制体本身入抽堆；6 或更多构造把收到的源对象入抽堆、另画一份副本。[构造分支](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ShowCardAndAddToDrawPileEffect.java#L24-L74) 的两者均先预览 1500 ms 并随后 [请求视觉归堆](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/ShowCardAndAddToDrawPileEffect.java#L118-L124)；[成员守卫](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/Soul.java#L234-L245) 判断在堆中的是不是 Soul 拿的对象，所以不能默认两个分支都有相同长尾。保留置顶/置底/随机语义，以后续 5 对 6 夹具验证。
- [Armaments](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/ArmamentsAction.java#L30-L86) 升级的是手中同一对象。需要选牌时升级并把原对象放回；升级版在原位对合格牌各自闪光。[闪光](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/CardFlashVfx.java#L23-L37) 以实时牌位置、角度、缩放为绘制基准，源码对象 500 ms。此类不发生成，不从牌堆发射；是 [创建识别夹具](sth-handoff.md) 的新负控。没有本项新原片。
- 非战斗边界：[Neow REMOVE_TWO](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/neow/NeowReward.java#L126-L140) 给两个实际选中对象安排偏移的 Purge 表现并移出长期牌组。[Purge 寿命](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/PurgeCardEffect.java#L28-L39) 2000 ms，[Purge 尾段](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/cardManip/PurgeCardEffect.java#L122-L143) 最后 500 ms 附加淡出和粒子。此前 Steam 剪辑仅确认在两张牌上出现相似视觉，不能据片独立证明那次就是同一个事件或真实长期归属。只作战斗消耗反例。

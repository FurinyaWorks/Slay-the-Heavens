# STS1 战斗震动：覆盖账本，不用一招代表全部

## 先定义“全部”

项目八族：斩击、重击、投射、毒素、束缚/减益、增益、防御、持续伤害。**家族不是镜头类别。** 另外分别核对：玩家→敌人、敌人→玩家、自身；单击、多击、单波多目标、多波多目标；受伤、全挡、破盾兼失血、零伤、致死、状态免疫；以及镜头响应来自起手还是接触、仅角色抖还是整幅画面、横/纵/持续震荡。八族演出版都可进清单，不能宣称每个卡牌/敌人/变体都测过，不能因为某一组合不成立就硬造组合。

覆盖栏：**实录验证** = 有可归因的逐帧测量；**源码确认** = 固定社区镜像可追到触发，未用录像证明该路径；**待录** = 当前还不能说覆盖。稳定结论只针对所列录像范围，分辨率不混比。见下方“需要再取证”。

## 录像测量 · 每行一个独立样本

| 样本/风险维度 | 观测与量化 | 判定 |
| --- | --- | --- |
| 普通 Strike，玩家→敌，单体 | 720p/30fps，F594 刃接触，F595 可清楚读出红 6；F595–600 震，F597 多块背景与 HUD 同步约 +12–13px | **整屏、接触** |
| Clash，玩家→敌，重型呈现、一次判定 | 1080p/60fps，F196 预闪，F208 掉血，F209 起震，F210 约 +22–24px；有反摆，F224–225 附近回稳 | **整屏、接触**；冷暖双刃不等于两击 |
| Dagger Spray，玩家→敌，多波多目标 | 600×207/30ms，F22/31 两波 HP；F23、F33 宽画面固定块约 +4、+6px | **每波均有整屏响应**；内部请求次数未知 |
| Die Die Die，玩家→敌，单波群攻 | 600×207，白刃铺满时 F69–83 稳定，F84 伤害前约 +7px，F91 伤害开始，F92 约 +5px，F99 回稳 | **预震及伤害阶段有整屏响应**；不能把每个单波都做成预震 |
| Tempest→Lightning，重复落雷 | 600×228，F104 首见落雷尚未见横移；F107、110、111 约 +3、+5、+6px，后续 F143 又约 +6px；F159 近基准 | **重复冲击伴整屏震动**，不是飞行就先抖；密集段无法逐个电球唯一归因 |
| Blizzard，冷系铺场 | 600×228，F24–26 局部霜效，F29 共同横移约 +2px，F33–37 稳定；片中仅 1 目标 | **本片轻微横移**；镜像另外有纵向请求，不能拿低清采样否认或宣称已复刻 |
| Bouncing Flask，投射但只施毒 | 600×207，F145–150 飞行/施毒，F195 后续施毒；分离背景块 F140–218 保持基准 | **目标局部、未见整屏**；没有拍到之后的毒伤扣血 |
| Defend 获盾，玩家→自身 | 720p/30fps，F606 蓝盾可见、HP 80/80 不变，F604–628 固定块不移 | **局部，未见镜头震动**；获得盾和盾吸收伤害不是一个类 |
| Static Discharge，纯增益 | [故障机器人实录](https://video.hardlimit.com/videos/watch/78bdb74c-97cc-4f2f-baa6-956198c46bde) 720p/60fps：F4310 新图标和局部绿光，生命 85/89 与既有 14 盾不变；F4310–4365 两块背景、两处 HUD 均 0 px | **纯增益样本局部；不能覆盖伴随轰鸣的状态动作** |
| 下颚虫获盾（攻击之后） | 720p/30fps，攻击 F1004–1009 明显震；盾动画 F1014–1026 独立窗口未测到偏移 | **获盾未见整屏**；不是纯增伤样本 |
| Acid Slime Lick，敌→玩家减益 | 720p/30fps，F2448 有局部交叉符号及 Weak，42/80 不变，F2430–2488 五块稳定 | **局部，未见镜头震动**；不代替真正 Entangle 的样本 |
| Acid Slime 敌袭被完全挡住 | 720p/30fps，F2742 出 Blocked/起震，F2743 六块约 +15px，F2749 归零，HP 不变 | **全挡也有整屏震** |
| 下颚虫打穿盾，敌→玩家 | 720p/30fps，F741：80HP+5盾，F742：盾耗尽、80→74；F743–748 震，F745 约 +13px | **爆盾兼伤害也会震**；不叠成一次双倍冲击 |
| 下颚虫无盾受击样本，敌→玩家 | 720p/30fps，F1003 无盾扣 7（74→67），F1004 同向约 +15px，至 F1009 | **整屏**；不是只给玩家攻击做镜头 |
| 致死一击 | 720p/30fps，F1191：下颚虫 8/44→Dead，跳 9，同帧约 +15px；F1198 后消散未见单独二次震 | **击中有震；这次死亡没有独立复震证据**，不能排除 Boss 专属演出 |

## 从源码反查，避免漏掉录像没拍到的类型

核对的是 [社区反编译固定提交 319009d5](https://github.com/aeubanks/sts/tree/319009d5df0a82d9fb0f23cc22322286c6a87ec0)，不是官方公开源码，也不把数值视为 STH 原生参数。文本扫描有 61 处直接调用 shake/rumble/mildRumble，另扫了 ShakeScreenAction 和角色局部动作，排除事件、升级、营火、门、片尾等非战斗调用。61 是源调用位置，不是 61 个可见招式；还存在间接事件/条件，不能当动态行为全量证明。

- **整屏不是简单把对象移一下。** [ScreenShake L20–91](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/helpers/ScreenShake.java#L20-L91) 更新 viewport 的宽或高；有横向来回、竖向尺寸变化、短中长/持续震荡，淡衰减，且有设置/黑边分支。录像不同位置偏移不一致并不意外。Clash Canvas 用整屏平移近似，不能作为每层精确复刻。
- **标准击中与格挡分别触发。** [StrikeEffect](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/StrikeEffect.java#L20-L43) 对伤害维度分低/中/高；[扣减 Block](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/core/AbstractCreature.java#L150-L185) 有独立整屏路径，格挡获得是另一条 [GainBlockAction](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/GainBlockAction.java#L47-L54)。
- **先抖也可能是正确的。** [Die Die Die](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/cards/green/DieDieDie.java#L34-L39) 在群伤前另排震屏。[LightningEffect](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/LightningEffect.java#L31-L48) 有独立冲击；[Blizzard](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/BlizzardEffect.java#L20-L40) 和 [WeightyImpact](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/WeightyImpactEffect.java#L47-L68) 有专属纵向请求；[LaserBeam](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/LaserBeamEffect.java#L34-L52) 有持续 rumble。它们不能套普通 Clash 的横移。
- **邻近事件可能误归因。** [ApplyPowerAction](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/common/ApplyPowerAction.java#L128-L177) 有角色局部抖动分支。[下颚虫 Bellow](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/monsters/exordium/JawWorm.java#L120-L133) 则在增力与获盾前另排整屏震；另有 [EmpowerEffect](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/vfx/combat/EmpowerEffect.java#L15-L25) 的短 rumble。不能说 BUFF 全都不动。
- **施毒 ≠ 毒伤跳血。** [PoisonPower](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/powers/PoisonPower.java#L56-L66) 在目标回合排 [PoisonLoseHpAction](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/actions/unique/PoisonLoseHpAction.java#L34-L50)，继而进入正向掉血与 [StrikeEffect](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/monsters/AbstractMonster.java#L653-L680) 路径。持续/自损、反伤、0 伤和濒死还各有上下文。不能用施毒那段说 DOT 不震，也不能将源码名义参数当实录。
- **击杀可有独立例外。** 普通下颚虫淡出未见额外二次震，但镜像多名 Boss 的专属死亡路径有 rumble。层级归因必须把起手、命中、击杀演出分开。

## 分类验收，防止再漏

每个新增样本必填：源平台、原帧率/PTS、方向、是否伤害与盾变化、至少 2 块分开的场景背景与两处 HUD 的跟踪、目标局部姿势、起/峰/反摆/归零、白核与颜色余韵、声音证据或缺失。先用完整正常速度接触前→后比较，再逐帧。禁止只裁目标后就宣称是/不是整屏；重复出片须有一次独立视觉复核。原生还要验开关、手机低档、稳定点击热区、同波群攻不按人数叠加和全屏 28 槽真实租约（尚未证实现有共享池），不得把普通的浏览器能力计为已通过。

素材：Clash 为 Interface In Game 的 Attack Enemy 1920×1080/60；Silent／Defect 为 Steam 发行方原 GIF；Strike、盾、减益、击杀使用 [Svend Hansen 的 Ironclad Speed Climber](https://video.hardlimit.com/videos/watch/5d469631-af54-454d-addf-b17f5fc88584) 原录 720p/30（原研究包内有流探测和源哈希）。录像动量来自固定特征匹配，模糊/遮挡释放误匹配，不无条件复制像素；检测未超阈的用“未测到”，不是绝对零。

## 需要再取证

- 纯毒伤实际结算、其他周期扣血/反伤、自损，不能以 Bouncing Flask 稳定那一段代替。
- 单独治疗/加力量/仪式（已有 Static Discharge 的纯增益反例）、原版真正的束缚动画、免疫/未格挡零伤、盾刚好破与还剩盾分开测；已有若干源码入口但缺对应清晰片段。
- 明确的垂直重砸、扫场激光持续震荡、Boss 独立死亡，需要完整全景的对应实录；有源码确认，不假装原型或这些场景已经实机调好。

**可下结论：现在覆盖了代表样本和主要正、反例，但不算全覆盖。** 只有 Clash 有 STH 开关三栏原型，其余这里是原版录像/源码证据。逐招原生复刻仍未做。

### STH 八家族逐项归位（本轮不是逐卡验收）

| STH 分族 | 原版镜头证据覆盖到哪 | 还差什么 |
| --- | --- | --- |
| melee 斩击 | 普通 Strike、致死斩击、双波 Dagger、单波群攻，均有原始帧；另有敌方受击结果 | 同卡不同敌人、不同设置与掉帧复验 |
| heavy 重击 | 重型视觉 Clash 用作现有 A/B；绝非所有重击同方向 | 垂直重砸、典型钝击、Boss 独立震荡 |
| projectile 投射 | 电击和霜效画面有独立测量；施毒投射是无震反例 | 纯飞行/命中分别测；持续炮束全景 |
| poison 毒素 | 弹瓶内只施毒不扣 HP 的状态支路已确认 | 原版拍到施毒后独立周期扣血的样本 |
| bind 束缚/减益 | Lick 减益只确认此样本局部反馈 | 真正的绑定、免疫、状态被清除 |
| buff 增益 | Static Discharge 实录只见局部；源码区分普通 ApplyPower 与带震的 Bellow/Empower | 纯治疗及更多增益，以及混合演出的视频定量 |
| defend 防御 | 玩家及敌方获盾未见镜头震；接触时全挡和破盾均测得震 | 精确等额 vs 还剩盾、两方对称测试 |
| dot 持续伤害 | 仅有源码结算可追，不能把全罩不震假设为真 | 非毒 DOT、自损、反伤、周期 HP tick 与零伤 |

与 [STH 当前 develop 反馈分类](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/src/lua/abyss_skill_feedback.lua) 对照时，把镜头层独立于八族和形状；触发消费已结算事件并可根据招式加前导镜头。正常或减少动态都保持判定、热区和 HP 事件不变。

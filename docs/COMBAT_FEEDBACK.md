# M1 基础战斗演出（TASK-29）

基于 develop `7fee95e`（含荆棘被格挡吸收与最终格挡封顶 999 修复）；只优化表现，沿用 PR #19 的岩金/钢蓝主题和 C 档点选。规则、数值、随机数和回合仍由同步核心结算，未引入异步战斗系统或新依赖。

## 已实现

- 真实攻击牌飞向目标，随后命中闪光、受击位移、实际伤害/格挡飘字、HP 与残影；格挡牌显示蓝盾，能力/状态用对应状态图标、语义色和层数提示。
- 敌方回合横幅 → 当前行动者及其意图高亮 → 每段攻击/格挡/施法 → 下一敌人 → 我方回合横幅。中毒和荆棘显示状态名、来源日志；死亡淡出后才进入胜负横幅及结果页。
- 玩家实际失血才轻微抖屏；完全格挡不抖屏。普通出牌约 0.4 秒恢复输入，0.6 秒飘字与 HP 残影可并行收尾。多段普通伤害每段 0.2 秒、敌人意图间隔 0.45 秒、回合横幅 0.9 秒，全部取现有 `Theme.motion`。
- `abyss_events` 保存与每个事件对应的轻量视图快照；只复制运行字段，规则表/意图等只读定义共享。`abyss_feedback` 只操作原生控件。UI 消费成功命令新增事件一次，完成后清空已消费帧并保留事件表身份，避免整场累计。
- 表现故障不回滚或重放已提交的规则，恢复最终画面与输入；音效故障单独隔离。替换战斗会取消旧队列与残留效果。宿主只在队列结束后切奖励/失败页面。

## 平台降级与待验

| 项目 | M1 方案与边界 |
|---|---|
| 原生动画 | 使用现有 OnUpdate 与控件 setter 插值，避免依赖未经本候选验证的 Tween 完成回调；最长单帧只推进一个可见步骤，不跳过整回合。没有改主题时长。 |
| 飞牌 | 复用批准卡面尺寸、类型图标/底色和名称的简化飞牌；0.2 秒直接取 `motion.base`，原型文档 0.18 秒没有另设一套常量。完整卡面飞牌、角色动作和岩粒子细化留 TASK-4。 |
| 受击位移 | 幅度取现有 `space.s`；抖屏取 `motion.shakeAmplitude`。数字、状态图标、盾牌复用已有图库。 |
| 状态 | 本地实现状态图标脉冲及已有状态文字层数；永久图标阵列与多状态拥挤处理仍由 TASK-4 打磨。 |
| 控件规模 | 游戏内容树 1154 个控件，加 stage/全画布底板后导入树共 1156 个；最大直接子项 50（MCP 上限 60）；仅新增 32 个固定控件，不随事件分配控件。实际帧率和手机/主机安全区未验。 |
| 音效 | `Theme.sound` 使用平台目录中的 UI 基础音候选；`game.PlayAudio2D` 接线并输出 `ABYSS_AUDIO`。目录与已有工具实测说明不能代替本候选实际出声与听感验收。 |

## 验证与交接

本地回归：攻击/格挡/敌方回合、多段、多敌、群体、能力/减益、中毒、反伤、击杀、胜负与宿主过渡；6 个种子、最多 120 条真实命令逐步比较直接规则与 UI 命令的运行状态和 RNG；消费帧释放；重复点击、故障注入、音效不可用、切局取消和空闲残留清理。规则原子性旧测试继续保留，新增状态/格挡事件的预期顺序同步更新。

本地、CI、平台静态检查、存档导入和真实试玩分别记录；TASK-29 保持 In Progress，直到实机验收完成。原数值候选由现有完整游戏入口进入，不添加调试战斗或改变初始牌组。

2026-10-23 交付证据（代码提交 `ca202b8ca57a459f97b220db4cc57e5463b9f2c5`，PR #52）：

| 层次 | 本轮实际结果 |
|---|---|
| 本地 `npm run check` | 通过；JS 180 通过 / 14 权限相关跳过，Lua 189 通过，Python 12 通过 / 1 权限跳过。战斗 UI 30、事件 3、宿主 9、原子性 14，保留最新荆棘/999 格挡回归。 |
| 正式 CI | [Quality 39880758640](https://github.com/CHNISam/Slay-the-Abyss/actions/runs/39880758640) 的 check / presentation 均 success。后续文档提交的门禁另看 PR 检查。 |
| 平台构建/写副本 | `build/feedback-candidate`；20 Lua 模块语法/静态检查 0 错误、12 条项目自定义控制器方法警告；结算图 22 节点、编辑器计数 72，编译及副本写入通过。 |
| 官方存档导入 | **已由用户手动导入并打开**；新存档 `1073741834`，名称 `abyss-feedback-ca202b8`，MCP 已复读。20 个 Lua 文件只增加官方 UTF-8 BOM，去除 BOM 后全部与交付代码一致；UI 复读共 1156 个控件，含反馈容器。此前自动 run 在 18 秒因切前台失败，不代表这次手动导入失败。 |
| 真实游戏反馈 | **用户明确确认攻击、格挡、敌方逐次行动三种反馈都看到了**。当前截图显示战斗胜利及三卡奖励、生命80/80、金币114、本场+15；静态截图不作为动态效果的独立录像证据。特殊场景、多设备和性能尚未逐项实机验收。 |
| 音频/日志 | **音效尚未确认**，没有新客户端日志；目录仍只有06:29旧启动故障日志，不能冒用。失败自动 run `49a81efb-1911-404b-922f-35001a793e82` 无日志/截图/录音，不能据此判断本次手动试玩是否有异常。 |

可人工导入候选：`build/abyss-feedback-ca202b8.gil`。SHA256：`DB50892159B6F2FB3C059E3EBC1285BC451893E84EA448E873050F3BE53E7C24`。原始 SDK 构建结果在 `build/feedback-candidate/*.json`，失败请求/结果在 `build/feedback-platform/start-retry.json`、`status-resume.json` 和 `playtests/49a81efb-1911-404b-922f-35001a793e82/`。这些是本机未提交产物；源码和本说明随 PR 交付。保持 `liveWriteEnabled=false`；没有改写正式存档或发布。

本次手动试玩的本机证据：`build/feedback-platform/user-imported-game.json` 与 `captures/3c0ebc2e-72e6-4022-b74e-fb3ebc2bc13f.png`（640×480，PrintWindow 静态截图，不能作为手机/主机画布验收）；`imported-ui.json` 为官方存档 UI 复读；`imported-script-hashes.json` 记录20个Lua的BOM差异及正文一致性。TASK-29 继续 In Progress，等待基础音效核验；不需要重新导入这一候选。

实机衔接 TASK-3.2 / TASK-3：记录同一 SHA、候选 hash、官方新测试存档编号、runId、屏幕尺寸及本轮截图/日志或录像。先真实出攻击牌、格挡牌、结束回合，观察整个回放，再补多敌、多段、状态和胜负。日志以 `ABYSS_FEEDBACK <kind> source=… target=… amount=…` 对照核心结果；音效另以 `ABYSS_AUDIO` 与实际录音验证。不得拿本地替身或旧 v6 实机截图替代。

M4 TASK-4 只承接更精细的岩元素技能、动作/命中/死亡效果、正式音效选择与节奏、多设备预览和性能/体验验收；不重复实现本次队列及基础反馈。

## 打击感精修（TASK-29.1）

在 PR #52 的事件队列上只改表现：规则、伤害结算、随机数和事件内容不变，事件仍只消费一次。参照初代 Slay the Spire PC 的反馈机制与节奏（接触帧、命中停顿、按伤害分量抖屏、敌人逐个蓄势出手），岩元素视觉语言独立实现，没有使用他人素材或动画。

| 项目 | PR #52 | 精修后 |
|---|---|---|
| 出牌 → 命中 | 匀速直线飞 0.2 s，到达前一帧消失 | 前 30% 上提蓄势、旅行者后撤，之后加速冲向目标；到达帧就是接触帧，卡牌在命中点缩散（0.12 s） |
| 命中停顿 | 无 | 实际失血的攻击命中停顿 0.05 s，重击（实际伤害+被格挡 ≥ 12）或致命一击 0.1 s；停顿时击退、闪色和数字保持峰值，停顿计入步骤时长 |
| 普通攻击 | 菱形闪光、左右抖动 8 px | 横向岩晶斜光，单向击退 12 px 后缓回，敌人身上泛岩金色；不抖屏 |
| 重击 | 与普通相同 | 等比扩散的岩晶爆裂，击退 16 px，数字放大 2 倍，按伤害比例抖屏 |
| 多段 | 每段相同 | 每段攻击者重新前冲，冲击横竖交替成十字，数字左右交替；每段仍为 0.2 s + 停顿 |
| 群体 | 每个目标各 0.2 s，死亡穿插其中 | 逐帧涟漪落到每个目标，新增横扫带从落点展开，只播一次命中音；击杀延后到横扫结束并成组倒下，只播一次死亡音（三敌两杀 1.6 s → 1.0 s） |
| 格挡 | 盾牌常亮 | 获得：盾牌收拢成形，格挡图标弹一下；完全吸收：盾牌震颤、不抖屏；破盾：盾牌外扩淡出后再扣血 |
| 持续伤害/反伤 | 与攻击相同的菱形闪光 | 中毒/荆棘图标脉冲与紫色闪色；没有命中停顿，中毒不击退，荆棘只轻微后退 |
| 状态生效 | 状态图标淡出 | 图标放大压印，减益下沉、增益上浮，角色半强度语义色闪色 |
| 敌人死亡 | 0.35 s 淡出 | 先岩金闪色，再压扁下沉并淡出，岩晶碎片外扩 |
| 敌方行动 | 高亮后直接结算 | 沿用 0.45 s 间隔做蓄势：攻击意图后撤，非攻击意图上浮；接触帧前冲并播放音效，之后回位 |
| 回合横幅 | 静态显示 | 从左滑入、停留、向右滑出，底板先展开 |

参数：`ui_theme.json` 的 `motion` 新增 `hitStop`、`hitStopHeavy`、`heavyHitDamage`、`anticipation` 四项，其余时长与位移全部取已有的 `motion` / `space` 令牌。Lua 里只保留三个曲线形状常量（弹出过冲、轻微鼓起、闪色强度）。

成本：只新增 1 个固定控件（`feedback/sweep`，导入树比 PR #52 多 1 个；未重新导入复读），所有效果仍复用每个角色的 `impact` / `shield` / `floating`。效果帧内不换图，图片只在步骤切换时设置；每帧每个活动角色只合成并写一次位置、缩放和颜色。输入锁、取消、切局清理和故障恢复路径不变，故障时额外清除姿态、横扫和卡牌残留。

回归：`tests/lua/feedback_polish.lua` 13 项，覆盖普通攻击、重击、多段、群体+击杀、获得格挡、完全格挡、破盾、非攻击意图、中毒、荆棘、状态生效、致命一击与死亡、帧成本/取消、命中停顿中故障恢复；既有战斗 UI、事件、原子性和宿主回归不改断言并全部通过。

效果对照：用本地 Lua 分别运行 PR #52 与精修后的 `abyss_feedback`，对 10 个相同场景按 60 fps 记录原生控件状态，再左右同步回放（[对照页](https://claude.ai/artifact/VGMVmHv4pRtptc7iJmZLsi)，私有链接，需要所有者共享）。这是控件轨迹重绘，不是游戏内录屏。

未验收：没有打开原神，实机观感、帧率、手机/主机画布、平台 `SetLocalScale` 非等比缩放表现和音效听感都未验证。音效只调整了触发时机和去重，仍使用 `Theme.sound` 现有编号。

## 战斗表现跃迁契约（2026-12-05，Project Soul）

本节在既有只读事件队列、同步核心结算与零 RNG 副作用前提下，沉淀官方素材注册 SSOT、卡牌生命周期与四段火焰消耗、双职业（岩旅行者 + 伊涅芙）打击感/充能球演出、VFX 池优先级驱逐、音效通道限流及三档低成本呼吸待机的长期设计契约与已证伪方案。离线渲染与 Lua 回归均以真实生产 Lua 与双职业配置实测；官方编辑器容量、GIL 打包与实机视听验收仍标 `UNVERIFIED`。

### 1. 官方素材注册 SSOT 与原生 UI 特效约束

- **唯一事实来源**：全部静态贴图（`image`）、2D 音效（`sound`）及 2D UI 特效（`uiVfx`）统一在 [ui_theme.json](../data/presentation/ui_theme.json) 登记并通过 `assetRegistry` 记录语义与校验状态，由 [build-ui-theme.mjs](../scripts/build-ui-theme.mjs) 编译为单份 `abyss_theme.lua`（构建产物剥离 authoring 元数据）。Lua 与构建脚本禁止硬编码未登记魔数编号；选型与审计统一通过 [ugc-asset-search](../.codebuddy/skills/ugc-asset-search/SKILL.md) 执行 `verify-theme` 核对官方五类目录，严格隔离 2D `Public/UIVfx` 与 3D `EffectPlayer`。
- **`UIAnimationControl` / `FullscreenUIAnimationControl` 平台硬边界**：
  - 特效资源 ID 在编辑/导入期静态烘焙到控件（**无运行时 `SetAnimation` / `SetEffect` 切换 API**），运行时仅可控制播放、停止与显隐。
  - `UIAnimationControl` 的层级受平台限定为 `AboveAllControls` 或 `BelowAllControls`，无法插入手牌、角色与 HUD 的中间层级；`FullscreenUIAnimationControl` 不接受 `layer` 字段（已在 [native-candidate-preview.mjs](../scripts/native-candidate-preview.mjs) 校验）。
  - 断线重连会重置活动中的原生特效播放状态；`Theme.uiVfx` 登记的 17 项特效目录状态为 `oss_verified`，实际原生运行时表现保持 `status: "native_unverified"`，待官方导入验收。
- **容器直接子控件硬上限**：`battlePanel` 正式生产树直接子控件已达 **60 / 60（0 余量）**。所有新增表现池必须挂入 `battlePanel/feedback` 或其子容器（如 `feedback/exhaustVfx`、`feedback/vfxLayer/vfxBolts`），且空闲态保持 `active: false, visible: false, raycastTarget: false`。

### 2. 卡牌全生命周期与四段火焰消耗契约（P0-1）

- **真实实例 UID 与来源区分**：[abyss_card_flow.lua](../src/lua/abyss_card_flow.lua) 严格按卡牌实例 UID 与权威事件 `detail.origin`（`hand` vs `using`）区分**手牌直接消耗**（在手牌原槽原地起燃，如 `True Grit` / `Burning Pact` / `Second Wind` / `Fiend Fire` / 虚无回合末）与**出牌后消耗**（在 `playedCard` 命中点起燃，如 `Impervious` / `Seeing Red`），绝不按牌型猜测归堆。
- **非阻塞提交后四段火焰消耗**：核心规则先同步提交消耗，随后由 `battlePanel/feedback/exhaustVfx/burst1..2` 休眠 2 槽环形缓冲池并行完成 0.64 s（快速模式 0.32 s）燃烧（`Theme.image`：`flame 110038`、`ashDissolve 104006`、`smokePuff 105103`、`glowWide 106057`、`twinkle 104002`、`sparkle 104003`）：
  1. `0.00–0.12 s`：琥珀白焦灼闪光、上抬 +34 px 与 1.14× 膨起、边缘初燃，触发去抖 `card_exhaust_burn(50039)` / `card_exhaust_ethereal(50622)`。
  2. `0.12–0.32 s`：双层错相垂直火舌（`flameOuter` / `flameCore`）、`ashDissolve` 碎裂、卡底焦化与文字灼毁。
  3. `0.32–0.46 s`：焦核内缩消散、4 枚上升余烬火星与 2 朵上升灰烟漂散（`reducedMotion` 降为 2 火星、0 烟雾、无抖动）。
  4. `0.46–0.64 s`：余烬彗星沿二次贝塞尔弧线飞入 `exhaustIcon`，抵达后清零并回收槽位，触发 `pileBump('exhaust')`。
- **迷你卡面飞牌、交互手感与安全复位**：[official-card-flow-layout.mjs](../scripts/official-card-flow-layout.mjs) 将 `playedCard` 与 `cardTrail1..10` 升级为 8 子节点带框迷你卡（含阴影、稀有度边框、职业底板、牌型彩条、插画框、费用徽章与描边卡名，空闲全休眠）；支持发牌交错（0.06 s / 快 0.03 s，`card_draw_tick 50947`）、悬停抬升与邻牌让位（保持安全区不重叠点击带，`card_hover 50944`）、切线对齐贝塞尔瞄准箭头、回合末批弃牌（`card_flutter 30014`）、洗牌流带（`card_shuffle 50929`）、衍生卡金闪、`retain` 脉冲与三堆统一弹跳（取消/离战/换战强制复位缩放至 `(1,1,1)`）。

### 3. 双职业打击感、充能球演出、VFX 池优先级、音效限流与呼吸待机（P0-2）

- **蓄势与语义化打击**：重击（如 `Bludgeon`）以 0.18 s（快 0.08 s）岩系蓄势预告（蓄力姿态 + `vfxBolts` 降落岩柱光束 + 地面聚能环）取代原 0.8 s 静止卡顿，衔接 `slamImpact(110031)` + `shatterBurst(104004)` + `fissure(110037)` + 80 ms 顿帧 + `hit_heavy(40224)`；普通/多段斩击采用 `slashArc(110029)` / `slashClaw(110030)`；群体横扫采用 `slashCrescent(106090)` 按 `174° → 190°` 弧扫；格挡使用薄光环 `ringThin(106022)` + `shield_materialize(40322)`，破盾触发 `shieldBreak(110044)` + 弹道碎晶 + `block_break(40201)` / `block_shatter(40199)`；池化敌人死亡收敛为 0.65 s（快 0.40 s）下沉消散 + 上升余烬；敌方回合横幅复用 [abyss_v25_turn_notice.lua](../src/lua/abyss_v25_turn_notice.lua)（`+0` 控件）。
- **伊涅芙充能球与起始遗物**：[abyss_orb_view.lua](../src/lua/abyss_orb_view.lua) 对激发/溢出移位执行指数平滑插值（`1 - exp(-13*dt)`）；[abyss_orb_feedback.lua](../src/lua/abyss_orb_feedback.lua) 实现生成汇聚（`orbChannel 110036` + `50519`）、集中光晕（`Defragment`）、跨场电弧/暗影射线/冰晶脉冲/等离子耀斑（复用 `vfxBolts`）及专属球类音效（`40064` / `40391` / `50382` / `50392` / `50414`）；[lowcost-relic-art.json](../data/presentation/lowcost-relic-art.json) 补齐 `cracked_core` 10 图元绘制（`+0` 静态控件）。
- **VFX 池四级优先级驱逐**：[abyss_combat_vfx.lua](../src/lua/abyss_combat_vfx.lua) 采用 `P4 CRITICAL > P3 HIGH > P2 NORMAL > P1 LOW` 驱逐策略与同级游标轮转，并按画质档（A/B/C）缩放碎片数量，防止低优先级装饰闪光挤占重击、破盾、激发或伤害数字。
- **确定性音效限流**：[abyss_combat_audio.lua](../src/lua/abyss_combat_audio.lua) 基于单调时钟执行按通道冷却、高优先级抢占（`block_break > block_gain`、`hit_heavy/geo_slam > hit`、`orb_evoke > passive`）及 50 ms 内非关键声部 3 条并发上限，关键 P4 里程碑与死亡声部不丢弃，详见 [AUDIO_RICHNESS](AUDIO_RICHNESS.md)。
- **三档低成本呼吸待机**：[abyss_actor_motion.lua](../src/lua/abyss_actor_motion.lua) 区分岩旅行者、伊涅芙及悬浮怪呼吸曲线，结合 `lastPose` 写入去重严格分档：`Tier A` 30 Hz、`Tier B` 15 Hz 量化、`Tier C` / `reducedMotion` / 隐藏舞台 **0 写入/帧**。

### 4. 已证伪 / 淘汰方案（避坑记录）

- **运行时切换 `UIAnimationControl` 动画 ID**：平台无对应 API 且层级仅限全顶/全底，已证伪；战斗中层动态 VFX 以休眠静态贴图池组合实现，`uiVfx` 仅留作未来实机验证后的独立顶/底层原生特效。
- **直接向 `battlePanel` 新增子控件**：已触及 60/60 硬限；新增池必须挂载在 `battlePanel/feedback` 等余量容器内。
- **早期视觉负例**：单星紫色扁平消耗矩形、覆盖角色躯干的巨型实心蓝盾（`102014`）、巨型纯黄增益箭头、0.8 s 静止重击停顿、僵硬水平橘条横扫及 `-90°` 倒扣马蹄形 AoE 斩波，均在实渲对比后淘汰。

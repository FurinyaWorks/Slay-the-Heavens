# Dot B｜STH 原生战斗反馈接入与并发验收

## 判定

**现有八类是规则事件的表现词汇，不是八套新特效待从零实现。当前生产没有已确认的「全屏共享 28 粒子池」，也没有可许诺的 28 个空闲原生槽。** 28 作为本次原型的新增共享预算，和原生既有成本分别计量。仅看浏览器 Canvas 不能放行原生、不能换算 GIL 容量或移动帧率。

只读基线：远端 develop `32a15219aecd145c59cb1b2fcf477e5556766e5d`，实际 checkout 后读取；历史 Hotfix 指定点 `b44daff932a2a63c15b34bfbe5c70172b0441340` 从本地 Git 对象独立读回（远端 Hotfix 读取时 HEAD 已为 `33c8af0257ef2a6c2a72b41e6bc52a88c812da63`，不冒称后者完成验证）。以下锚点属 develop；不直接改 Hotfix，不写生产代码，不发 PR。

| 生产路径 | develop Git blob | b44daff9 Git blob |
|---|---|---|
| `src/lua/abyss_feedback.lua` | `3d9be32fd2eb04e4b3d0e3ec468c07b2eddfed0f` | `04ff137108fee20f129a7f7ef1ba916d48f0087e` |
| `src/lua/abyss_feedback_actor_painter.lua` | `a4a487e2b59e6508e2cf67ec2deee41d8f5f0bdb` | `b2de33082afd27b96b3b23d4a9ed56e2ef797958` |
| `src/lua/abyss_skill_feedback.lua` | `1382d00a38dfb6ba6a1b26a963d8ae513b685cdd` | 相同 |
| `src/lua/abyss_card_flow.lua` | `e2de7025e53509409b0d4bb92905b6c9adb6d6c0` | `486b63e804f138ee7a1ba1dc8241bdf9d3b99731` |
| `src/lua/abyss_monster_intent_particles.lua` | `0bd58f0c67fea624a5e3090c0188326a2869f2b7` | 相同 |
| `src/lua/abyss_monster_intent_particle_view.lua` | `d96642b8624130a984f5e10a2f48b806fc76d3da` | `b0b0c877da00a2389e308906cce5c6f1c1a8f627` |

## 现有占用和边界

- `scripts/ui-layout.mjs:69–71,418–436` 生成一个战斗 `feedback/sweep`、一个 `playedCard`（根+4 子控件）、10 个 `cardTrail`（每个根+3 子控件）、横幅与死亡遮罩。单 `sweep` 同时被投射预演和 AoE 尾迹复用，不是通用粒子池；同一帧先写 sweep 后写 cast，后者可覆盖前者。单英雄/各敌表面另有 `impact/shield/floating`，按 actor/表面所有；不能把这些或意图、手牌、HUD 视作 28 槽的空闲备用。
- `abyss_card_flow.lua` 的 10 trail 有真实排队、固定表面与可见生命周期。进手有现有插值，弃牌有错峰旋转，消耗有现有缩燃/图标着色；不是 10 个裸粒子（布局是 40 控件），不要重复画整卡。以帧中 uid/pile 变化和真实终点选路；其他离手可能是 power、purge、autoplay 或战斗清理，不能一律画燃烧。手牌/选中/说明热区非粒子池。
- `abyss_monster_intent_particles.lua:85+`：UNKNOWN 0.5 s 生成、1.5 s 生命，STUN 0.67 s 生成、2 s 生命；无全局 28 限额，隐藏/死亡停止生成时旧粒子仍走寿命。以独立 cosmetic RNG 运行。`abyss_monster_intent_particle_view.lua:140–145,200–225` 每演员状态，各绑定 behind/after 层，已有更新/回收所有权。不要偷用、削减或把意图可读性列作最低优先级。现有全部原生占用会随敌数量、交叠寿命与 UI 句柄构成变化，本报告不伪报全屏实测峰值。
- 计量账本分为 ① 原型新增共享活动节点峰值（≤28），② 原生候选实际新增静态控件/后代及动态同时存活（所有权分组，含既有卡动画、意图、演员表面），③ 系统总真实控件、写入、CPU/内存与 GIL 平台读数。若指令「28」意为含所有生产既有子系统，则目前没有达标证明，须先明确计数边界并实测；不能换定义假过关。

## 已有接缝与设计要求

1. **事件→决策**：`abyss_battle_actions.lua:148–182` 在执行 Run 命令前捕获 Events.frame/事件游标，调用成功后才 `feedback:begin`；行为早已提交，视觉播放读影子快照，不写 Combat/RNG、重算伤害或接管输入。 `abyss_feedback.lua:631–678` 建立既有只作用于表现的事件队列；专用游戏动作等待/奖励门保留。新纯 Lua 采样模块如需要另立，登记 `config/architecture.json` UI 层，依赖方向只读事件/Theme。
2. **八类分辨**：`abyss_skill_feedback.lua` 现有 `resolve/sample/travel/cue`。melee 快斩；heavy 大幅度重冲；projectile 细长飞抵；poison 错峰上浮；bind 先飞后合拢；buff 上升扩张；defend 护面；dot 短小衰减。纯读、无控件分配、无规则 RNG。精确 `definitionId + intentId`（现码如 `red_guard/red_guard_2`，旧文档示例叫法不是直接可复制的 ID）；按真实效果、命中、阻挡、状态/治疗分类，可保留 none。酸液/spores 的视觉标签不等于中毒已施加；`status_damage` + 实际 poison id 得 poison，其他 `status_damage/hp_loss` 得 dot，不用「玩家和敌人都要可演示」反向捏造不存在的技能/规则。
3. **先飞、后接触**：`abyss_feedback.lua:494–509,554–575,681–693` 已在 play/intent 段以真实演员锚点尝试 projectile/poison/bind travel；当前循环找的是本动作段首个异源 target，没有额外证明严格命中同一来源与合法事件类型。新接线必须限定当前动作及真实 source/target 和 damage/status 类别，回弹/召唤/同帧额外目标不可误导；缺目标/句柄即省略装饰。切到 contact 帧前清 travel，不凭另一个 VFX 时钟改掉血顺序。群攻各 target 的生命/数字来自真实事件，不把单条主轨迹复制为规则价值。
4. **更新/状态**：`abyss_ui.lua:349+` OnUpdate → GameUI 生命周期 → `abyss_battle_actions.lua:247–267` → `feedback:update`。保留队列每帧渐进、快档业务等待、独立演员效果/受击姿态与死亡/逃跑；新增 hit-stop 只能影响视觉，不让反馈槽耗尽、帧卡顿、降档或沉默声音改变输入/规则/RNG。现有自然完成可保留尚未落完的同局尾效；取消、失败、替换、退出则重置并安全解除旧 owner。
5. **层级**：只用原生可复用的平面形状/内置图标、位置/比例/旋转/颜色/透明度；容器不抢 pointer。把卡牌轮廓、命中核心、遮罩、意图和受击数字与可丢弃粒子分层。不要用外部/自定义 PNG、Shader、模糊、发光叠加、Canvas 合成或 WebAudio API 当原生实现。网页仅可作为表现演示，原生项须逐个证明工具/版本映射。
6. **音频唯一所有权**：现有 `abyss_feedback.lua:225+,309–315,392+,406–475,554–575` 发出 Theme cue，`abyss_ui.lua:297–303` 查 `Theme.sound[cue]` 调 `game.PlayAudio2D(id)`，`scripts/build-native-audio-game.mjs` 是正式有声构建入口。当前 hot path 没有调用 `SkillFeedback.cue`；要接只替代、不叠播并保持玩家 hurt、敌人开招、格挡、接触→死亡、群攻首击/每轮去重、多段的真实触点、治疗正值/状态语义。原型假声/WebAudio 或离线 cue 回执不是真机已听到，勿凭空指定编号或增加音轨。

## Dot C 并发红线/验收矩阵

- 统一新增效果槽权属，`generation + slotID + effectOwner` 不允许重复挂载；使用固定 28 槽和下限降级，动画热路径不新建句柄/纹理。为主接触/关键轨迹留余位；先减分叉/重复碎粒和长尾再抢额，绝不吞主命中、单位 HP / 格挡 / 状态、目标反馈或事件。允许退回现有单 impact/sweep；分配失败只影响装饰，无阻塞等待。容量测试用 0/27/28/29 超额、累加需求大于 28、同优先级稳定序、旧代际回收不能误释放新代际。
- 实际按轨并发：满手十张弃牌错峰 + 新抽牌/真实消耗 + 群攻多段/同帧多目标 + UNKNOWN/STUN 在幕后持续 + 下一合法动作；覆盖重复 AoE，例如 Whirlwind，每轮一声、各轮都保留；重击/投射切回 AoE 测旋转/位置/颜色归位；多敌死亡同时测试，不用额外塞规则事件；玩家死亡、可复活跨 0、敌逃跑、召唤/分裂重绑目标分别覆盖。
- 记录按帧和事件序列（frame、dt、Run/Combat 代际、action/event 序号、actor、family、cue、overlay/slot live/free/high-water/drop/reclaim）；断言投射出现在伤害/状态之前且接触帧不留残影，音频与 UI shadow 顺序一致；对同一操作有/无新增 VFX 快照比较整个 Combat/牌堆/事件序列/RNG、总声 cue 和按规则解除输入的帧。断言飘字、生命/护盾、状态词、选中标记、拖拽/长按/帮助、结算没有被新增层遮挡或截事件。
- 测正常/快档，60/30 fps 模拟与长 dt，卡顿/立即取消、退出重进、下一局、切屏/旋转、遮罩或结算转换、连续 10+ 轮、native handle 失效/写失败、音频缺失及重绘重入；清理后 active=0（允许正常尾效先自然收尾），无旧代新写、重复注册、非活动场景写入/泄漏，稳态同帧重复渲染不能推进时钟或无意义写平台。
- 先用 `tests/lua/{skill_feedback,skill_feedback_native,card_flow_feedback,feedback_continuous_cards,monster_intent_particle_game_ui,feedback_start_recovery}.lua` 回归，再同一原生有声 GIL 走 PC/低端实体手机（含用户常用 iPhone 14 Pro 做对照）。对照同种子、脚本、画质与相同客户端版本；留峰值及场景日志（清晰标注测试方法、设备、检测开关）。浏览器 A/B 是独立关卡，不替代 Lua/原生回放或官方数据。

## 平台与证据

[官方《负载计算功能》](https://act.mihoyo.com/ys/ugc/tutorial/detail/mho2hirgodxi) 本次索引抓取支持：静态计算推荐值/风险提示、动态检测应在试玩前开启且本身有开销、结束后报告自动导入、存档超限才明确禁止上传。已读 [仓库当前负载门禁](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/docs/PLATFORM_LOAD.md) 与 [既有技能实验](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/32a15219aecd145c59cb1b2fcf477e5556766e5d/docs/research/battle-life-effects.md)：60 直接子控件为仓库当前客户端原生 UI 约束；20 MB 关卡/3 MB 服务器是仓库记录的面板指标；旧 8.96 MB 明确不绑定当前候选，16 MB 为文档内部预警而非官方禁令，当前项目 19 MB 上线目标也不是官方口径。未找到 28 或所列图形特性的官方硬规则原文，因此把后者视为本次原型及原生可移植性限制（不因此放宽）。旧文档反编译镜像只作历史引用，不能给出原版官方或实机一致性结论。

正式候选仍需 `verify:platform-load` 绑定 sourceCommit/buildId/candidateSha256/payloadDigest；核对官方编辑器容量、静态全局/区域、动态四类异常、PC/手机真机触控和实际音效。**本审计不含官方导入、真实原生帧时间、音频听感或容量放行证据。**

本次独立离线复验：在精确 develop checkout 运行 `build:data`、`build:theme`、`build:ui`、`node scripts/map-ui-layout.mjs` 后，上述六个定向 fixture 全部退出 0；其中纯分类 54 断言/120 真实意图，原生控件替身 7 组、连续卡 4 组、启动恢复 5 组。日志：`evidence/baseline-native-tests.log`。此为现有基线，不是新原型的 28 槽并发通过证明。

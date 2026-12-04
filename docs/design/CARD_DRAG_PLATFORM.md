# TASK-30 原生拖牌离线交付与平台待验

2026-10-23。基于批准稿 `UI_DESIGN.md` 的 A 档跟手拖动；C 档点选备用仍保留。本文记录离线证据，不作为桌面或手机实机验收。

## API 依据与限制

本机 MCP 附带的官方指南离线副本：
`D:/MiliastraTools/genshin-miliastra-mcp/knowledge/official/guide/mhtakr07vej4.md`
（页 ID `mhtakr07vej4`，标题「附录/客户端控件API文档」）。

- 枚举表第 431–439 行列出 `CursorDown`、`CursorUp`、`CursorDrag`、`CursorBeginDrag`、`CursorEndDrag`、`CursorClick`。
- `ClientUICursorEventAreaControl` 第 823–827 行声明 `AddCursorEventListener(eventType, callback)`，回调接收 `CursorEventData`。
- `CursorEventData` 第 835–844 行声明只读 `dragging`、`touchId` 和 `GetUIPos()`、`GetPressUIPos()`、`GetUIPosDelta()`。`GetUIPos()` 返回以画布左下为原点、与布局同单位的坐标。
- `ClientUIContainerControl` 第 929 行声明可写 `disableCursorEventPassthrough`。代码在拖动捕获容器上设置该属性，避免通过捕获层操作其他控件。

本次只读取本机文档和源码，没有调用 MCP 或启动官方客户端。MCP 的 workflow / platform-rules 内容分别对应本机 `src/server.mjs` 的 `WORKFLOW` 和 `docs/PLATFORM_RULES.zh-CN.md`，已阅读相关约束。

以上声明证明接口存在，**未证明**跨控件拖动时 `CursorDrag`、`CursorUp`、`CursorEndDrag` 的具体派发顺序或捕获语义，也未证明手机触摸与桌面等价。因此同时监听起始卡牌和可见拖动捕获层的拖动/抬起/结束事件，按同一个触点与手势去重；这仍需实机核对，不能用模拟回调替代。

## 当前正式瞄准

正式候选使用 `official-assets-first`。固定控件池由 [战斗 HUD 组装](../../scripts/official-battle-hud.mjs)生成，[共用绘制器](../../src/lua/abyss_battle_aim_arrow.lua)消费目标判定结果。固定池包含 15 个沿二次曲线排列的原生圆点和 1 个复合箭头。自由瞄准为白色，箭尖跟随指针。锁敌后变红，箭尖指向敌人命中中心，并有缩放反馈。兼容配置继续使用菱形轨迹和圆环。正式药水采用点击选瓶、确认使用、点击目标的顺序。

Steam 发行预告片约 1:03.3 可见有间隔、随曲线方向旋转的红色分段，分段朝箭头端变大，末端为更大的独立箭头，敌人四角有黄色锁定标记。该镜头只覆盖锁敌和出牌，原版自由瞄准的颜色与锁定动画时序仍待连续实录。涉及原版保真的产品裁决，应引用可追溯的原版实机画面及 Owner 最新决定。[Steam 发行预告片](https://store.steampowered.com/app/646570/Slay_the_Spire/#app_gameplay_trailer) · [Lagavulin 实机画面](https://articles-img.sftcdn.net/auto-mapping-folder/sites/3/2018/07/slay-the-spire-attack.png) · [The Champ 实机画面，第 26 页](https://www.cs.cornell.edu/courses/cs5152/2026sp/lectures/lecture15/slides-15.pdf#page=26)

[2026-10-29 的 Owner 记录](ui-canvas/README.md#瞄准连线拖牌--药水共用)要求恢复更早的菱形轨迹。其后先后实现过[星点链](https://github.com/FurinyaWorks/Slay-the-Heavens/commit/e7098ac3d82357c250db432878f7947def7ad5bd)和[连续弧线](https://github.com/FurinyaWorks/Slay-the-Heavens/commit/fb1ce50de05843191ba402c5fc1dc3efb182b17a)。[集成提交 7adc71b6](https://github.com/FurinyaWorks/Slay-the-Heavens/commit/7adc71b6)恢复了兼容星点渲染，同时引入了一条注释，称连续箭杆真机表现较差，本次在相关提交和集成 PR 中未找到带候选身份的原始对照验收。此说法保持未核实。[独立虚线预览](../../experiments/native-ui-preview/battle/approved_arrow.lua)记录另一次历史实验。[#629](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/629) 留存的是后来的触屏箭尖定位及模拟器验收。

测试检查有效目标、自由瞄准、箭尖方向和终点、固定池与取消清理。正式画面对照和实体设备以实际构建候选验收。

## 2026-10-23 至 24 日 TASK-30 离线行为

- 按下后保留普通点击语义，移动达到共享主题中的 8 个设计单位才进入跟手状态。以实际画布大小及 stage 缩放将左下原点坐标换成中心原点坐标，宽屏留边也参与换算。
- 无目标牌依据 `Combat.canPlay(uid, nil)` 判定。指针在主题 `cardDrag.playArea` 内松手即提交一次 `Run.play`；无需落在角色上。不在有效区域内，即使之前越过金线也取消。防御、能力、群攻共用入口，不按牌名硬编码。
- 需要敌人的牌越线后进入瞄准：牌停在金线下方，虚线与准星表示目标。只命中合法敌人的头像与 `reticlePad` 触控容差范围，横向不超出各列分界；空地、死敌、顶栏或屏幕外不自动选敌，即使只剩一个敌人也不例外。松手重新校验合法性。
- 第一次点击选牌，再次点击原牌取消；目标牌点敌人执行，无目标牌点标注「出牌区域 · 点击出牌」的战场区域执行。区域置于角色与手牌后方，绑定按下时的选牌版本、UID、槽位、战斗、回合与触点；重复 Click/Up 或换选后迟到的确认不会重复提交。
- 金线和提示显示合法性；目标牌只高亮当前锁定的敌人。无效松手恢复手牌布局。金线以上区域止于顶部控件下方，不包含手牌、药水、结束回合或屏幕外。
- 手势绑定 run、battle、回合与 touchId；抬起前重新校验。先消费手势再调用出牌，防重复 Up/EndDrag 和晚到 Click 使用移动后的手牌槽。新的物理 Down 才恢复点击输入。演出、换战斗、失活、缩放中断均取消手势。
- 平台枚举不可用时保留点选说明和点选路径；原生入口传入真实 `Enum.CursorEventType`。未增加未经文档证明的指针或触摸 API。

## 验证账本

| 层级 | 本次结果 |
|---|---|
| 离线 Lua / UI 控制器 | `battle_ui.lua` 36 项通过；其中 6 项新增拖动场景组，覆盖真实 `Run.play` 和核心状态，不是 HTML 原型回归 |
| 代表无目标牌 | 防御、能力和群攻代表：defend / inflame / cleave / thunderclap；不声称全部卡池拖动覆盖 |
| 取消与保护 | 空地目标牌取消、非法区域、重复 Up/EndDrag/Click、跨触点、不可用条件牌、能量变化、敌方回合、演出锁、失活、移除卡牌、替换战斗、连续出牌及移动中缩放 |
| 画布坐标 | 离线覆盖 1280×720、1600×900、1920×1080、1560×720；不代表这些设备已实际操作 |
| 完整本地检查 | `npm run check` 通过；Python 13 项中 1 项因 Windows 无符号链接权限跳过，原有硬链接测试仍执行 |
| 平台 Lua 编译 / 存档写入 | 本次未执行 |
| 副本导入 | 本次未执行 |
| 游戏内鼠标 / 手机触摸 | 本次均未执行；不能视为实机通过 |

## 下一次平台验收

使用存档副本、保持 `MILIASTRA_ALLOW_LIVE_WRITE=0`。分别记录桌面与手机：拖起后跨过金线空地松手、回手牌取消、拖到两个不同敌人、空地取消攻击、连续出牌、滑过结束回合/药水后取消、能量不足、演出期间触摸、拖动时改变窗口尺寸。核实回调归属和触点 ID，并观察画面、能量、手牌、目标及日志。

若捕获语义不能满足要求，应记录实际派发顺序和缺失事件，保留 C 档，同时明确 TASK-30 仍未完成；不能将点选可用、离线测试或原型效果当成拖牌实机通过。


## TASK-37：中断后的卡牌点击绑定（2026-10-23 离线修复）

原本的全局点击抑制位会被其他控件的 Down 或牌库关闭清除，旧触点的 Click 随后可确认另一触点刚选中的牌、换回合/重开后的同槽牌，甚至领取当前奖励。新增按卡牌槽保存的按下/释放身份，绑定触点、run、phase、battle、turn 与 UID；奖励则绑定同一奖励对象及选项。缩放、失活或身份变化取消许可，匹配 Click 在执行前单次消费。控制器见过 Down 后，卡牌不能再走无按下依据的点击降级；从未收到 Down 的宿主仍保留纯点击，坐标不可用和无 touchId 的完整 Down/Up/Click 仍支持 C 档。没有冷却计时或触点历史表，不改规则数值、主题、布局。

回归由真实 GameUI、战斗规则和生成控件树驱动，新增两文件各 11 组，拆分前后 22 组断言完全相同，保留既有 15 秒单文件预算。最终 22/22 通过；退回原生产代码时为 8 过 14 败。原 BattleUI 43、拖牌边界 7、GameUI 15、牌库 6 组通过。测试用受控卡组/敌人/初始生命建立边界，后续换回合、失败重开、地图进入、击杀、奖励和牌库开关执行真实命令；这不是自然完整通关，也不证明原生事件实际派发顺序。

部分源码快照的离线全量尝试没有通过正式门禁：补齐固定基线缺失的审计脚本后，npm check 为 645 项中 605 过、40 失败，40 项均因缺 Fengari；未安装依赖。系统 Native Lua 5.4 另行通过全部脚本，Python 16 项通过，不能替代仓库 Lua 5.3/Fengari 与当前提交的远端 Quality。本次未执行 MCP、平台编译、存档写入/导入、桌面/手机实机或发布；TASK-30 的平台负责人、状态和 AC 不变。


## 2026-10-23 拖牌瞄准修复（用户实机反馈）

用户实机反馈：攻击牌拖动时被放大的牌（1.22 倍，约 180×254）盖住敌人，看不出选中了谁；把牌拖到敌人脸上也打不出；无目标牌必须让指针本身越线，「牌已经差不多过线」也不出。根因是命中判定用的是指针，而且只认 102~120 的头像方块，而玩家实际是用牌来瞄准的，指针常常停在牌下半部，也就是血条或更低的位置。

改为：越线按牌身计算，越线后保持就绪，拖回手牌区才取消；攻击牌越线后停靠在线下，用虚线弧加瞄准圈指向目标；敌人按列吸附，列外吸附最近敌人。用户随后补充强调「牌已经拖出去了想打，却变成取消出牌」必须杜绝，因此加入就绪回差，空地也不再取消。这一改动偏离了 `UI_DESIGN.md` 第 4 节「攻击牌拖到敌人身上」的字面写法，理由是批准稿的意图是「拖到敌人即打出」，原生实现为了贴合这个意图才这样调整。点选 C 档不变。新增 dragLayer 子控件 `aim1..aimN`、`reticle`，原生 UI 树需要重新生成并导入；离线测试已覆盖，**平台编译、导入、桌面/手机实机均未执行**。

2026-10-24 TASK-30 交互修订：取消重复点击原牌出牌、最近敌人吸附和越线后在无效区域仍提交的旧语义；当前行为以上述规范为准。旧测试迁移到明确区域确认，新增 `battle_ui_card_play.lua`。最终离线验证结果见 TASK-30 附件本轮记录；本轮未编译平台候选、未导入存档、未做鼠标或手机实机。

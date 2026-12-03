# M3 药水操作实机记录（2026-10-24）

固定源码为已合入 develop 的 `31a8f371b53b9b55f03f2e0a7af7f21488c2cd71`。本轮正常副本已官方导入为测试存档 **1073741845**，在正常资源下完成商店购买、主动丢弃、同种补回、跨房间使用和空槽重按。**这是道具入口的实机切片，M3和TASK-14.1全量验收仍未完成。**

候选SHA256为 `8cec5746b51bdac99cb747f2bd146d364d30f31fa3ac4d04852834fa7273d042`；官方导入副本为 `6b6210a12e0a926b0b421a378ff825c0784b12a422c42d725c014c7b3213df7d`。47个模块和2298个控件读回匹配，静态0错误/32警告；没有加入自动驱动或改写库存/生命/金币/敌人。最初开局与首战有人协助，不把首战全过程归因给Agent物理输入。下列商店至退出操作均由本轮工具实际点击。

## 实际观察

| 操作 | 输入前 | 实际结果 | 截图 |
| --- | --- | --- | --- |
| 商店购买第一瓶火焰药水 | 114金币，0/3瓶 | 支付50，余64，槽1持有火瓶 | [购买后](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/potion-owned.png) |
| 选择槽1 | 尚未选择，确认禁用 | 显示效果，确认可用 | [选择后](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/potion-selected.png) |
| 确认丢弃 | 槽1火瓶，64金币 | 槽1空，确认重新禁用，金币仍64 | [丢弃后](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/potion-discarded.png) |
| 买另一商品中的同种火瓶 | 64金币，0/3瓶 | 再支付50，余14，库存1/3；两个商品各标售出 | [同种补回](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/potion-rebought.png) |
| 带至第3层下一场战斗 | 火瓶1，赤甲虫12/12，青甲虫15/15，能量3/3 | 药水与原槽保留 | [使用前](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/battle-before.png) |
| 短按火瓶 | 选中赤甲虫 | 赤甲虫死亡；青甲虫仍15/15；库存归零；能量仍3/3，玩家仍79/80 | [使用后](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/battle-after.png) |
| 再按原空槽 | 0/3瓶 | 青甲虫、生命、能量、金币均未变 | [空槽重按](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/empty-repeat.png) |
| 主动退出并离开 | 第3层战斗，79/80，14金币 | 官方失败结算，再实际返回编辑器 | [结算](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/settlement.png)、[返回](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/editor-returned.png) |

火瓶基础值为20，但本次命中12血目标，日志记录实际伤害12；此例验证致死与消费路径，不能单独认证未截断的20点伤害。未覆盖满槽替换、战后发瓶、其他药水及全部遗物触发。

## 本轮日志与审计边界

工具于本轮确认 `client-script-log-ticked` / `log-subscribed`；自动菜单流程随后失败，用户协助打开了新局。该新局的原生日志为 **2026/10/24_19:31:08，第27号**，真正离开后于19:51落盘。原文件和解析结果随证据保存，106条实际打印包含：

- 第2条：`ABYSS_UI ready`，本轮初始化成功。
- 第99条：`ABYSS_FEEDBACK damage source=player target=red_louse_1 amount=12`。
- 第101、103条：赤甲虫死亡及药水使用反馈。
- 第104、105条：客户端退出请求和服务端 `ABYSS_SETTLEMENT_DEFEAT`。

这里使用0起始recordIndex。未出现 `ABYSS_UI failed` 打印；不把它外推为完整错误通道或全玩法无错。未运行全屏UI接受门禁，因此不宣称整体UI通过。

候选构建前的结算图完整载荷审计通过；**官方重序列化后严格字段审计失败**，原报告保留。补充差异诊断发现44处布局、121处省略的数值0，以及省略的false和字符串0；没有调整正式审计器或把严格失败改成通过。此次真实服务端失败结算属于单独的运行时证据。

自动流程的首次导入失败、重试失败、编辑器未就绪失败和已订阅后找不到试玩菜单均保留在本机 `.artifacts/m3-live-20261024/live/playtests/`。没有把失败的runner状态改成成功，也没有把它当成完整100秒自动冒烟。另一个显式种子7命令驱动副本只构建，**未导入/未试玩**。

完整SHA、各文件hash、日志关联及范围见 [receipt.json](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/archive/pre-lightweight-2026-12-02/docs/evidence/m3-live-31a8f37/receipt.json)；该切片仅属于31a8f37，后续地图导航/意图UI合并不复用此截图认证。

## 复用操作

按用户建议，已更新 [千星奇域技能](../.codebuddy/skills/miliastra-wonderland/SKILL.md)，增加 [官方客户端步骤与恢复](../.codebuddy/skills/miliastra-wonderland/references/official-client.md) 和参数化会话宿主。保留同级权限、接管已有状态、文件框定位、真实日志落盘和截图新鲜度的实证经验。

技能校验通过；宿主语法检查、实际MCP连接、资源/工具schema保存、只读get_capabilities和正常关闭通过，响应确认liveWriteEnabled=false。新宿主的物理输入分支沿用本轮已使用的同级宿主模式，尚未单独重新执行活跃输入，不冒称这部分已通过新脚本测试。

# 第一幕背景结构 R3｜保留为实验，不集成

**两位非作者盲审都选 R3 继续精修，都不认为已达到原版的背景完成度。** A 为实取当前场景，B 为 R3。不是火光、粒子或重新调色的实验。

原版依据：[原录像 02.583／03.117](https://interfaceingame.com/screenshots/slay-the-spire-player-turn/) 和 [另一场原版战斗 94.523](https://www.bilibili.com/video/BV1yK411Y7W7/?t=94.523)。原版暗空间被近处石墙、不同高度的柱边和前缘分段遮挡，脚下仍有完整战斗台。STH 的大紫洞露得太完整，左右架板齐平，容易读成单片背景。见[独立验收](ACCEPTANCE.md)。

R3 把远处单一紫洞改成带进深的厚石门，中层加左右不同的残墙，左边少量暖光限定在实体壁龛；保留原封印、四块原生光影、脚线、演员和 HUD。1280×720（桌面）和 1560×720（真实触屏布局）均从同一 Lua 捕获在原 Host 渲染。只换原有 **67 / 229** 条可见画笔行，仍是 **256** 个环境分配（250 个槽 + 6 个容器）、父容器最多 **60** 个可见直接子控件，无新增节点、无粒子。每画幅的非场景数据完全一致，前景单渲 SHA 相同，最终绘制项均 1798。成本只证明控件量没有增长，不是设备性能数据。

| 盲审 | 匿名票（两画幅 + 灰度） | 达标判定 / 具体失败 |
|---|---|---|
| 视觉独审 | Y（R3） | **NO-GO**。厚拱、嵌入式入口和残墙明确增加遮挡，但两侧像贴片，砌体没有落地，地面还是规则网格。 |
| 证据独审 | I（R3） | **NO-GO**。门与封印共轴，读成关着的一扇门而非更深的空间；两块水平搁板和远处宽屏翼没有独立层次，意图后有高反差横线。 |

复验：复用 [Act I 原 Lua 捕获流程与固定 Host](../README.md#身份与复验)，用 `node build.mjs DEVELOP_32a15219 raw-capture.ndjson TMP_VARIANTS`、`node render.mjs PINNED_HOST ATLAS TMP_VARIANTS/variants.ndjson TMP_RENDER`、`python audit.py TMP_VARIANTS/variants.ndjson --baseline A --candidate B --receipt TMP_RENDER/receipt.json`。两画幅的审计与渲染回执在 [r3/](r3/)；截图仅在私有评审，不将图集或原版截图提交到公开分支。未做官方客户端、GIL 容量、21:9、满手牌或生产集成验收。

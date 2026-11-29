# 第一幕光色研究｜玄武岩封印

**盲审结论：不替换现有背景。** 两位独立评审意见不一致，见[盲审记录](BLIND-REVIEW.md)。

解压私有交接包，打开 `index.html` 即可离线比较。点 16:9 或 19.5:9 切换同一场战斗的桌面／触屏横屏布局，可并排或拖动分界线；键盘 1–3 换版、W 换画幅。页面嵌入的是固定原像素，不是游戏、实时千星引擎或资产导入方式。

## 唯一变化

| 版本 | 场景修改 | 活跃环境图元／分配控件 |
| --- | --- | --- |
| A0 | 当前生成的 Act I，不删、不改四张原生光影贴图 | 229／256 |
| B1 | 两条现存行：远石 `CoolStoneShell` 冷提；前缘 `NearDepth` 暗收 | 229／256 |
| B2 | B1 加一个墙面暖光试验：把中心原反光 `MutedSealReflection` 现有槽移到左侧石刻。中心反光不会与墙光同时保留，不加任何容器或控件。 | 229／256 |

保持同一 Lua 捕获的正式旅行者图元、红虱、意图、血条、五张牌与 HUD。无动效、粒子、新几何、机制、主题或生产资源变更。原版实见的局部固定亮点见 [原版测量](original-light-observations.md)：它只为本轮选题提供参考，并不证明这些配色已胜出。两份独审已完成，不据此推进 B1/B2 真机集成。

四张原生产场景光影精确保留在 A0：`paintSlot3`（深处紫光 106057）、`paintSlot169`（封印反光 106057）、`paintSlot191`（暗顶 106095）、`paintSlot238`（近沿 106095）。B1 改最后一个的染色，B2 另外移动第二个现有槽；其余属性与顺序不变。每幅都是各自的真实布局 1280×720 或 1560×720，不以裁剪或拉伸来假装宽屏。两者各自统一相机、规则快照和外层 UI。

## 身份与复验

1. STH 精确 [develop 32a15219](https://github.com/FurinyaWorks/Slay-the-Heavens/commit/32a15219aecd145c59cb1b2fcf477e5556766e5d)，场景 Git blob `12751d0c655e13a1777a5a6cdb7b2dc251dd6a7e`。使用 production UI/data build（选项 `officialAssets`、`refinedReleaseMonsterArt`、`nativePageLifecycle` 全开），再走 Git 原 [capture.lua](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/3fc5818cdb0d75eb993b6725e36d676a4c01b2aa/docs/evidence/v2.2.0-enemy-ground-contact/simulator/capture.lua) + [隔离补丁](evidence/capture-viewport-phase0.patch)，只扩根画布和固定姿态时钟，不改变游戏源码。1280 桌面／1560 触屏均独立重复两次验证同字节；私有交接包里的原冻结 Lua 采集可从 `evidence/phase0-{1280,1560}.ndjson.gz` 直接重放。把同一采集分别复制到三版才能证明前景不变。
2. 用实际 `candidateBattleScene(1)` 与正式共池生成器逐行核对可见行的图像、位置、大小、颜色、填充和顺序，再做三版逆向可恢复的差分。调用：`node build-variants.mjs CHECKOUT capture.ndjson /tmp/study-variants`。核对 [桌面](evidence/row-diff-1280.json)／[宽屏](evidence/row-diff-1560.json) 的 0／2／3 行差异。
3. 渲染调用真实 [BeyondSimulator Host PNG](https://github.com/duduk233/miliastra-beyond-simulator/blob/7fb3af67d6fd775f5662c1ca0d90748cc94d5627/studio/host-png.js) 固定源码的函数和同源矩阵、裁切、字体排版、九宫格边界。没有新建或连接 MCP、启动编辑器，也没有实现自定义 Canvas 渐变。用 [源目录指纹](evidence/renderer-source-blobs.json) 校验原始 19 个源码文件；给本地目录同一清单命名 `source-blobs.json`，并提供 npm `@napi-rs/canvas 0.1.100`。模拟器 [图集说明](https://github.com/duduk233/miliastra-beyond-simulator/blob/7fb3af67d6fd775f5662c1ca0d90748cc94d5627/studio/docs/image-assets.md) 所列 `images/data.json` 保存为 `catalogue.json`，对应 13 种官方 `sprite/<id>.png` 与 `border/<id>.json` 原件保存为同名 ID 的 PNG/JSON；像素与元数据哈希在 [桌面渲染](evidence/render-1280.json)／[横屏渲染](evidence/render-1560.json)。真正的 106057/106095 完整图源与九宫格采样均参与绘制，非自画图。执行 `node render-pinned-host.mjs HOST_SOURCE ATLAS /tmp/study-variants/variants.ndjson /tmp/study-frames`。工具投影不是设备读回，字体/设备最终显示仍需官方验证。
4. 优先看每张 PNG 原像素，再抽查桌面／触屏 HUD 是否干净。每画幅的 3 个前景单独渲染 SHA-256 相同；所有 6 帧画布全覆盖，固定绘制清单每帧都是 **1798 项（含完整 HUD）**，0 个缺图。三版的完整像素各不相同；B2 相对 B1 的两块变化分别是原弱反光离开及新增暖照位置，完整 [像素差分](pixel-deltas.json) 不作为喜欢哪版的指标。
5. 重放两画幅时，把第 3 步的两个最终渲染目录命名为同一工作目录下的 `final-rendered-1280`、`final-rendered-1560`。以该父目录为参数执行 `python package-study.py <工作输出目录>`，生成可交互 HTML、分开的盲包和校对资料。浏览器回执见 [Chromium](evidence/chromium.json)。盲评阶段**不要把解盲钥匙和工程版页面一起分享给评审**。两个盲包分别可独立离线打开，另附无需打开 HTML 的 16:9、19.5:9 PNG。

未经 GIL 导出、真机、读写压力、设备性能、上线验证。这不是任何生产分支的修改。

# 战斗背景专项归档

研究冻结点：`30002e5e201dfc6a021fda4345788d7940a41667`。这是已经完成的取证、原型和评审记录，不是新的背景候选或上线许可。不动 develop、Release 或生产资源。

| 成果 | 从这里看 | 结论 |
| --- | --- | --- |
| 原版战斗背景取证 | [源码逐层](sts-source.md) · [原视频时码、取帧和复算](video-evidence.md) · [第二幕微动](video-followup/README.md) · [第四幕原版补证](video-followup/ending.md) | 源码、视频实测与待证项分列。第三、四幕没有 STH 同景通过项。 |
| 项目基线与覆盖 | [STH 基线](sth-baseline.md) · [原版逐项对照与验收门禁](REPLICATION-GATE.md) · [原生映射与预算](coverage-native-spec.md) | 不把静态提案、离线验证和原生上线混在一起。 |
| 第一幕静态 | [配色试验](act1/README.md) · [R3](act1/static-r3/RESULT.md) · [R4](act1/static-r4/RESULT.md) · [R5](act1/static-r5/RESULT.md) | R4/R5 盲审各有偏好，均未达到正式背景完成度；保持生产现状。 |
| 第二幕静态 | [原版／本作构图对照](act2/STATIC-EVIDENCE.md) · [R2 结果](act2/static-r2/RESULT.md) · [复现工具链](act2/static-r2/README.md) | R2 相对 R1 在两次独立盲审中胜出；仅离线构图通过，不代表真机验收。 |
| 环境微动与预算 | [可运行 Canvas 示意](index.html) · [第一幕失败与限制](act1/AMBIENT-REVIEW.md) · [第二幕萤火预算回执](act2/firefly/browser-receipt.json) | 不默认开启；现有池归属、真机与平台容量未完成验收。 |

## 怎么找回

- `archive-manifest.json` 列出冻结点内完整的 93 个 Git 对象（路径、Git blob 哈希、字节数），以后移动文件也可以从固定提交恢复。用 `git show <冻结提交>:<路径>` 核对内容；原版来源、时码及脚本均保留，复现实验不依赖本机缓存路径。
- I/II 两幕的真实 Lua Host 对照使用完整的实战快照、固定宽高及原生布局。每个结果页链接同轮构图源、渲染脚本、审计和画面回执。保留旧试稿与失败结论，勿以新结果覆盖。
- 三份私有预览保留在原对话附件／Library：`STH-Act-I-background-comparison.jpg`（第一幕 R4/R5）、`STH-ActII-background-R2.jpg`（第二幕 R2）、`STH-v2.2-battle-scenes.mp4`（两幕现状录像）。`STH-Act-I-atmosphere-study.zip` 保留早期全尺寸对照。公开仓库不放原版游戏截图、视频、平台图集或附件访问凭证。

# Dot B 战斗表现研究归档 · 2026-11-29

保留研究、原版逐帧索引、可运行原型和 STH 复测收据。仅为研发参考，不进入产品产物、不改变任何生产代码、质量门禁或发版分支。先前的 [battle-life-effects](../battle-life-effects.md) 保持原样。

- [八家族原型与验证](combat-feedback/README.md) · [可运行 HTML](combat-feedback/combat-feedback.html) · [参数和时间轴](combat-feedback/TIMELINE.md) · [落地切片及 Dot C 联调](combat-feedback/IMPLEMENTATION.md)。
- [原版录像与帧号](combat-feedback/evidence/sts1-black-box.md) · [社区镜像源码锚点](combat-feedback/whitebox.md) · [震动覆盖及漏项](combat-coverage/coverage.md) · [全屏反馈验收](combat-coverage/whole-scene-review.md)。
- [出牌与动作同步](combat-sync/出牌与人物动作-原版对照及验收.md) · [固定源码 Host 轨迹](combat-sync/STH-develop-60Hz-原生Host轨迹.txt) · [完整战斗录屏的实验和复现收据](scene-receipt.md)。

**证据别混用：** STS1 公开视频实测、社区反编译源码、浏览器设计原型、STH Lua SDK Host 轨迹、旧 GIL 的 BeyondSimulator 实录分别标注。没有官方客户端/手机版新增验收，也没有宣称八家族已全部复刻。用户要求的整屏反馈是场景、HUD 和人物协同时序，不是重画背景。

## 复现

直接打开 HTML；用 Node 在此归档目录执行：

```sh
node combat-feedback/evidence/check-prototype.cjs combat-feedback/combat-feedback.html /tmp/sth-combat-prototype-qa.json
node combat-feedback/evidence/export-keyframes.cjs combat-feedback/combat-feedback.html /tmp/sth-combat-keyframes.json
gzip -dc combat-feedback/evidence/prototype-keyframes.json.gz | cmp - /tmp/sth-combat-keyframes.json
```

首条是带 DOM/Canvas 替身的数值与预算检查，不是浏览器渲染。后两条复生成套参数，输出留在工作区外。第三方画面、反编译原文、音频、GIL 及大型原视频不纳入 Git；用证据表原出处及帧号复取。原交付视频留在原消息附件中，摘要和身份见场景收据。原 ZIP 两份 SHA-256 分别为 `6fe7930fbd48977dd1da70212834e70c8e3b5924d4600c8c9097a6ee211bd634` 和 `1e000c5bdf657faaf52a6630981729fc0bca3f1caf969a1c80448f787b3aae1c`。

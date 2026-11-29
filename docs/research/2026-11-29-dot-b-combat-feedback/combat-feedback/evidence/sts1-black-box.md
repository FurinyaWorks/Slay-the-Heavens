# STS1 Combat Feedback — 原片逐帧黑盒证据

结论：**普通 Strike、重单击 Clash、两拍多段 Dagger Spray、重 AoE Die Die Die、连续法术回执 Tempest+ 均有实拍；敌方 Acid Slime 有预警到格挡的完整视觉，但未录到这次攻击未被格挡时的扣血。** 观察的是录屏像素，不是游戏引擎事件、源码或输入延迟。

## 来源与可复核性

| 标记 | 来源和原字节 FFprobe | SHA-256 |
|---|---|---|
| A | [Interface In Game STS1 展示](https://interfaceingame.com/games/slay-the-spire/) · [Attack enemy MP4](https://interfaceingame.com/wp-content/uploads/slay-the-spire/slay-the-spire-attack-enemy.mp4) · 1920×1080，60fps，290 帧，4.833333s，单视频轨 | `628d59b2c996b0349f04e385badfd2870375e2afe2d17ee69ad6bd0bbbb1f815` |
| B | 同页 [Player turn MP4](https://interfaceingame.com/wp-content/uploads/slay-the-spire/slay-the-spire-player-turn.mp4) · 1920×1080，60fps，212 帧，3.533333s，单视频轨 | `7ba9f5cf4858e3cecf6d519c09d94dd2b0c9ad23f4da355d400f8e51b4a8fda8` |
| C | [STS1 发行方的 Steam 商店页](https://store.steampowered.com/app/646570/Slay_the_Spire/) · [Silent GIF](https://cdn.akamai.steamstatic.com/steam/apps/646570/extras/store_silent.gif) · 600×207，100/3fps，219 帧，6.57s，单图像轨 | `1d74c884452fe9f87986c40d73780934512cc49fc3e8bc7c54cb8de7ae6e37f8` |
| D | 同一发行方 Steam 商店 [Defect GIF](https://cdn.akamai.steamstatic.com/steam/apps/646570/extras/store_defect.gif) · 600×228，100/3fps，183 帧，5.49s，单图像轨 | `ba951dfe34acaf4f34ba2e1c01f7908e2bb0455971fa031cf9c167091a4ca437` |

F 为原解码显示顺序（从 F0 起）；时间为原 PTS 秒。MP4 时基 1/60000，GIF 时基 1/100。FFmpeg 7.1.5，drawtext 放在 select 之前，以及不使用 fps 滤镜、倍速/插帧。仅另存少量打标分析帧，不分发原片。Example:

```sh
ffprobe -v error -select_streams v:0 -show_frames -show_entries frame=pts,pts_time,best_effort_timestamp_time -of csv=p=0 attack.mp4
ffmpeg -i attack.mp4 -vf "crop=790:625:1110:170,scale=320:-1,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='F%{n} PTS %{pts}':fontcolor=white:fontsize=14:box=1:boxcolor=black:x=3:y=7,select='between(n,194,208)',tile=5x3" -frames:v 1 clash-onset.jpg
```

## A：Clash 是单次伤害，但也是重击视觉样本

连续起始帧 194–208（帧号见下；不随仓分发） · 扩展回执（帧号见下；不随仓分发）

| F / PTS | 画面 |
|---|---|
| 193 / 3.216667 | 瞄准阶段；目标 Slaver 50/50，敌方意图 8 |
| 195 / 3.250000 → 196 / 3.266667 | 195 尚无明显黄闪，196 敌躯中心出现局部黄闪 |
| 197 / 3.283333 | 冷蓝/暖橙两条长刃从上方对向入场 |
| 202 / 3.366667 → 203 / 3.383333 | 两刃在目标身上从相交点发展成明晰的 X；仍 50/50 |
| 207 / 3.450000 → 208 / 3.466667 | 207 仍 50/50；208 局部新星芒，首次出现小红 14 且目标变成 36/50 |
| 210 / 3.500000 → 216 / 3.600000 | 14 由很大鲜红变浅粉，碎片扩散 |
| 224 / 3.733333 → 246 / 4.100000 | 14 缩小泛白，牌旋转；之后能见相异的橙色弃牌轨迹 |

在片中从黄闪到扣血相隔 12 帧（约 200ms）；显著交叉到扣血相隔约 83–100ms；这些不是实际控制事件时间。双刃不等于两次命中，血量只发生一次可见变化。A 的普通 Strike 仅高亮，实际普通轻击见 E，不把 Clash 时间代用。

## C：Dagger Spray 的同目标两拍、多目标各自回执

卡面与关键帧（帧号见下；不随仓分发） · 连续起始帧 16–35（帧号见下；不随仓分发）

| F / PTS | 画面 |
|---|---|
| 16 / 0.480 | Dagger Spray 已亮牌，绿色刃扇开始，右边两敌血量 54/54 与 49/49，左侧敌 46/46 |
| 21 / 0.630 → 22 / 0.660 | 首个命中出现局部橙色星芒，右侧两敌扣至 50/54 与 43/49，新红 4/6；F24 左侧可见 42/46 |
| 30 / 0.900 → 31 / 0.930 | 第一组 4/6 已白且仍留在场上；第二组命中星芒、HP 再扣至 46/54 与 37/49，F32 已能同时看到旧白和新红数字，左侧 38/46 |
| 56 / 1.680 → 72 / 2.160 | 下一张是 Die Die Die；由大跨度白斜刃铺过战场，非上一张多段尾效 |
| 96 / 2.880 → 104 / 3.120 | Die Die Die 已在敌人局部弹出 13/19 一类数字，分目标读数保留 |

原片可见 Dagger Spray 两次伤害相隔 9 × 30ms = **270ms**；只为这个录像、这张牌和这次命中。绿色运动引导跨屏，星芒与伤害数字则各自落在角色附近；可以用本地形状做可读性对照，不复制素材。

## D：Tempest+ 的同目标连续法术回执（不同于卡牌多段）

关键帧（帧号见下；不随仓分发）。F55/1.650 显示 Tempest+；F104/3.120 已可见顶部垂直闪电，F112/3.360、F120/3.600、F144/4.320、F152/4.560 可见同一目标的鲜红 8 与独立星芒，期间 F128/3.840 可见另一道电击、F136/4.080 可见前一读数变白。辅证「同目标接力，每次命中各有回执」，不是 Twin Strike 或 Dagger Spray 帧距的证明，不以稀疏抽帧推算所有闪电的起始时刻。

## B：敌袭格挡结果，只有尾段

尾段（帧号见下；不随仓分发）。F0/0.000 已看到玩家侧上方 “Blocked” 与 “Vulnerable” 残字，比一切抽帧都早；F10/0.166667 已出现 Player Turn。不能由这份尾段确定起手姿势、预警时长、接触时刻、抖动轴/距离、未被格挡受伤或是否有真实 Hitstop。A 中 Slaver 意图 8 是预告图标，不能当作已拍到敌方攻击。A/B/C/D 无音轨。E 有录屏混音，下方给出边界实测。任何原型音效仅是主观设计/开关比较，不能声称已复刻原版音色或声画延迟。

## E：完整普通 Strike 与敌方 Acid Slime 攻击（全格挡）

来源：[Svend Hansen, Slay The Spire - Ironclad Speed Climber](https://video.hardlimit.com/videos/watch/5d469631-af54-454d-addf-b17f5fc88584)，录屏页面标示 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。两张标注对照图来自该录像，添加帧标并缩小，同许可，仅作非商业分析，不可当商用素材。原 PeerTube 720p fMP4（30fps / 1/15360 时基）以 HTTP Range 0–19,000,000 取前缀；该前缀 SHA-256 `80fb373e16c19f90c5de08ebb363e528e7818da3aef31878cf8e475f3e046fa1`，录像开头从 PTS 0 开始，测量帧远在截断片尾之前。标号与时刻为该原 720p 流，未经裁时或补帧。

### 普通 Strike

逐帧图（帧号见下；不随仓分发）。F589/19.633333 仍在用箭头瞄准；F591/19.700000 已付能量 2→1、牌向中间上移；F592/19.733333 首见目标局部干净的单道斜向青色刃波；F593/19.766667 尚无橙色命中星芒；F594/19.800000 目标局部小红 6、橙色星芒和 HP 减少；F595/19.833333 红 6 显著放大；F597/19.900000 转粉、稀疏碎线；F600/20.000000 数字泛白且生效牌已开始旋转退出。相较 Clash 的双线叠交和较大粒子簇，是一条短斜刃配单个简洁回执。能量可见变化至回执 3 帧约 100ms，并非手指/鼠标的因果精确输入延迟。

### 敌袭方向和格挡

逐帧图（帧号见下；不随仓分发）。F2690/89.666667 可见右侧 Acid Slime 上方红色意图 10，F2700/90.000000 至 F2720/90.666667 红色果断闪动集中在敌方意图上方；不能把该闪动描述为已跨场命中或角色位移。F2736/91.200000 左侧玩家身上尚无接触闪，F2740/91.333333 出现玩家局部青环星芒；F2743/91.433333 已显眼地弹出白色 “Blocked”，盾值减少而 HP 不变；F2752/91.733333 青色击中效果衰退；F2760/92.000000 玩家基本回到原姿态，Blocked 文字仍在。在这个例子，动作提示位于右，结果在左，完全格挡不弹红色扣血数字。本段未证明未格挡受伤的时间、全屏抖动、位移量或引擎冻结。

**音轨**：E 的探测有 AAC LC、48kHz、双声道，且 18.9–20.4 秒解码 `volumedetect` mean −35.3 dBFS、max −17.4 dBFS，故并非静音文件。它是整段录屏混音，未分离/验证音效边沿，也不从混音峰值推断音画延迟；不分发音轨，A–D 仍为无音轨样本。

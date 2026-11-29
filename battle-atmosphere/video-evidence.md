# STS1 实机录像取证

## 来源与方法

- [Interface In Game「Player turn」](https://interfaceingame.com/screenshots/slay-the-spire-player-turn/)：网站原录像 1920×1080 H.264；FFprobe 60/1 fps，212 帧／3.533333 秒。样本取自动作结束后。其[「Attack enemy」](https://interfaceingame.com/screenshots/slay-the-spire-attack-enemy-2/)同为 1080p60，290 帧／4.833333 秒，仅识别攻击污染，不计作环境动态。
- [Steam 官方商店 Launch Trailer](https://store.steampowered.com/app/646570/Slay_the_Spire/)；创作者另见 [Mega Crit Press Kit](https://www.megacrit.com/press-kits/slay-the-spire/)。用 [Steam 1080p HLS 视频轨](https://video.fastly.steamstatic.com/store_trailers/646570/205320/640196deb3169b2a1667340ab45f229af73caba7/1750566635/hls_264_0_video.m3u8)无重编码重封。播放清单标示 30，FFprobe 测得实际存储轨 **1920×1080、60/1 fps、5760 帧、96.000 秒**，不保证每秒有 60 幅不同画面。剪辑不可估算长期周期。
- [Bilibili 原版实况](https://www.bilibili.com/video/BV1yK411Y7W7/?t=94)补查 Act I。匿名媒体为 852×480 HEVC；FFprobe r_frame_rate 30/1，短段重封平均约 30.000，不当作高清或周期证据。94–95 秒的墙、开口、地砖关系一致，此处未看到同样的火把亮核；角色、伤害、闪电都不是环境动效。版本、设置与剪辑影响未知。
- [YouTube 无解说全流程](https://www.youtube.com/watch?v=6k_KtkX6w5E)的章节覆盖三幕，并可见 1080p60 流清单，但实际 CDN 返回 403；**未抽帧、不计入结论**。高清三幕改用 Steam 原始媒体。
- FFmpeg 烧入原始 PTS，**drawtext 在 select/fps 之前**，时间标签不在所统计 ROI 内。仅比较同镜头，ROI 避开人物、手牌、对白及命中。表中差值是所有像素和 RGB 通道的绝对差均值，范围 0–255；差图以最大通道差 ×5（仅展示时截断）。压缩、色彩重建及重复帧意味着“未观察到”不等于“不存在”。

## 三幕读数
| 场景 | 原 PTS／0 基帧号 | 环境 ROI vs 同帧背景对照 | 证据边界 |
|---|---|---|---|
| Act I / Exordium | 02.583–03.117；155/187 | 固定火把 **11.036 vs 1.510**；差值 >12 的像素 **32.733% vs 0.023%** | 同一锚点的亮核/光晕确实跳动，墙体不跟着大幅变亮；与镜像固定火把一致。0.534 秒不足以测火把／雾周期。 |
| Act II / The City | 01:10.900–01:11.300；4254/4278 | Boss 镜头青色光点 **0.012 vs 0.009**；两者 >12 均 0% | 冷远景、暖窗与近柱成立；未验证镜像链光及萤火的动效。24.800 的普通战可补构图观察。 |
| Act III / The Beyond | 30.967–31.300；1858/1878 | 深拱内 **0.003 vs 0.034**；两者 >12 均 0% | 确认深处和边缘层次，未观察到拱结构的位移；牌面放大不是环境动效。镜像悬浮件限定场景组合，本样未识别到该变体。 |

## 复现
私有包给三幕原始时标对照和差图、Bilibili 取样；公开分支只留来源、序号、ROI、哈希和脚本，不提交原版游戏截图、资产或视频。把三个源分别命名为 player.mp4、attack.mp4 和 official.mp4。Steam 源可用 FFmpeg 按上述 HLS 地址执行 -map 0:v:0 -c copy。然后运行：

    python rebuild-video-evidence.py <视频目录> <输出目录>

需要 FFprobe、FFmpeg（drawtext/DejaVu Sans）、Python 3.11+、Pillow 与 NumPy；HTML 不依赖上述工具。重封容器哈希只代表此次采样文件，换版本可能不同，应优先校对轨时标、帧序及 ROI。

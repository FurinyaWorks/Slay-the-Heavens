# 原版原片与复测

帧号以该下载文件的解码顺序、从 0 起算；页面播放器时间、转码后的帧号不可替代。没有插帧。只记录肉眼能辨认的事件，源码寿命不是录像的可见时长。

## Watcher · Just Lucky+ 与 Miracle

- [原录像页面](https://video.hardlimit.com/videos/watch/7cf48381-9471-4629-a351-e14a788fcf40) · [用于取证的 720p 编码](https://video.hardlimit.com/static/streaming-playlists/hls/7cf48381-9471-4629-a351-e14a788fcf40/634cc806-a0d4-4d9f-9c34-e3b542e09e94-720-fragmented.mp4)
- 1280×720，约 30 fps，time_base 1/15360，首帧 PTS 约 0.066016 s。SHA-256：`57c80c84c7ff80d71e47a553b7353bd8d2be8e582cff613d70532e3fbb3548ca`。
- f1956–1971 牌名 Just Lucky+；f1992–2064 占卜选择 **Defend**；f2070–2076 Defend 从选牌序列飞出，计数 12/1→11/2，Just Lucky+ 仍在出牌位。两段动作有重叠。
- f2076–2090 硬币从玩家侧抛出、翻转、沿弧下降，旧位置出现四角金星。约 f2092 币不再清晰可辨，星仍留到约 f2106–2108；敌人约 f2100 出现受击；f2106–2112 Just Lucky+ 本体才有自己的紫色归堆尾迹。并未使用“整团星跟牌转”的解释。
- 同一视频 Miracle f510–570：牌基本原地，暗烟先起，暖余烬滞留。与金币分开取样。

## Defect · Machine Learning+ 能力吸收

- [原录像页面](https://video.hardlimit.com/videos/watch/78bdb74c-97cc-4f2f-baa6-956198c46bde) · [原文件](https://video.hardlimit.com/static/streaming-playlists/hls/78bdb74c-97cc-4f2f-baa6-956198c46bde/2bd2e309-af7a-4e86-88aa-e105405751a7-720-fragmented.mp4)
- 1280×720，60 fps，time_base 1/15360，首帧 PTS 507（0.033008 s），每帧 256 ticks。SHA-256：`b447a77a92f1992b5cb8f59a513dd3e0a10554729ecd0107fd102dc33ddcfd6a`。
- f170–230（2.866–3.866 s）能读到牌名和能力类型；f240–280 玩家已有 +1 Draw 的反馈，但牌仍在中央。约 f290 开始缩转；f300 成有青白尾的小牌头；f310–340 先上扬、越过弧顶向右、下弯并从右回角色身前；f350（5.866 s）牌头已不可见，淡尾仍在。
- 这张牌是顺时针大回环，不是直接吸过去、也不是右下入弃堆。角色能力反馈早于吸收完成。源片可替换复测命令中的输入、哈希及帧段为 `between(n,170,350)`。在 1280×720 图上肉眼约得牌头 f300 (591,275)、f310 (636,149)、f320 (883,162)、f330 (809,452)、f335 (659,459)、f340 (422,418)，误差约 ±15 px；f344 玩家身前另见短白色反馈，尚不能认定是源码圆片。暂不把该尺寸写成所有能力牌的原版常数。

## Silent · 同一原片的三段分支对照

- [原录像](https://video.hardlimit.com/videos/watch/ce3600a9-5566-477f-a55d-50b97bf2f089) · [固定 720p 编码](https://video.hardlimit.com/static/streaming-playlists/hls/ce3600a9-5566-477f-a55d-50b97bf2f089/84b343b1-b591-44b4-afaf-b544071ca2b1-720-fragmented.mp4)
- H.264 1280×720，60 fps，204,828,688 字节，time_base 1/15360，PTS 首帧 507（0.033008 s）、步长 256。SHA-256 `29fcd5b99ddedcf0de59c12fe73e9a437e2899f97f68b7e4beb47ee6a954586b`。替换下方复测命令的媒体、哈希及区间（`between(n,5520,5800)+between(n,7990,8085)+between(n,12975,13175)`），保持 drawtext→select 和 passthrough。

| 片段 | 核验事件（0 起始帧号） | 边界 |
| --- | --- | --- |
| Prepared 主动选弃 | f12975（216.283 s）读到 Draw 1 / Discard 1；抽堆 15→14，f13050 新抽到的 Adrenaline+ 已在选择屏。f13125（218.783 s）清楚选中 **Grand Finale**。f13150 弃堆由 18→19、其绿色弧已开始而 Prepared 仍中央；f13165 弃 20，Prepared 发自己的另一条右弧；f13175 两弧重叠。 | 此次抽牌发生在选弃前，不是弃 Reflex 后额外抽；下次打出 Adrenaline+ 前抽堆仍 14。 |
| End Turn 六张批量弃牌 | f7990（133.200 s）弃堆 3；f8000 按钮变 Enemy Turn 时仍 6 张；f8025 近乎同步翻转下沉且弃堆到 9；f8030 六个亮芯，各连原牌位置，f8045–8050 六条起点不同的弧并行重叠，f8060 向右下收拢；f8075（134.616 s）敌方回合横幅已起、仍有尾，f8085 清。 | 按钮至清手还夹有其他反馈，不等于固定弃牌延时；不把六重叠照搬为固定资源配额。 |
| Setup+ 选牌置顶 | f5520（92.033 s）可读回牌顶说明；f5600–5640 选牌标题；f5700（95.033 s）确认 **Defend**，抽 34/弃 0；f5720 抽 35，Defend 绿弧向左，Setup+ 仍中央；f5750 左边接近结束、Setup+ 独立起右弧且弃 1；f5760 两反向尾同屏，f5800（96.700 s）清。 | 被选牌回抽堆与触发牌去弃堆是两条独立通道。计数更新无需等可见落点；本窗未验 Defend 下次入手费用。 f6300–6450 的后续窗口中，在 Quick Slash+ 于出牌区期间已见 0 费同名 Defend，f6410 名费明确、f6450 出牌；画面不单独证明由哪次抽取带入、内部对象 ID 或减费成因。不能拿 Setup+ 的位移当成 Tantrum 的随机插入证据。 |

复审：原片取证与独立看片分开执行；不以片中可见现象证明未出现的规则。

### 同一 Silent 原片：Blade Dance+ 无溢出生成

使用上节 Silent 已校验的 60 fps 文件。f10020（167.033008 s）牌名与生成四把 Shiv 可读，打出的中心牌之外原手有五张、含一把 Shiv；f10052 能量 1→0，新牌尚未出现。f10056（167.633008 s）四把半透明的青边牌体在中心牌下方在相邻采样帧内一起显形，f10060 向右下扇入手，f10064 卡面渐清，f10072–10076（167.899674–167.966341 s）进入扇形后共九张手牌，含 1+4 把 Shiv；抽 22/弃 13 仍不变。f10115 弃仍 13，f10120 已变 14 但触发牌仍在中央，f10125（168.783008 s）后它另行发黄绿尾归弃。前者是短程生成进手，不是同一条右向长尾。这个窗口有足够空位，不能据此证实 1+3 或 0+4 溢出的具体画面。复测帧段 `between(n,10020,10130)`。

## Watcher · 换姿态从弃牌回手与随机回抽

- [原录像页面](https://video.hardlimit.com/videos/watch/c7984861-50e2-40b1-893c-1d1c98a0d03f) · [固定 720p 编码](https://video.hardlimit.com/static/streaming-playlists/hls/c7984861-50e2-40b1-893c-1d1c98a0d03f/a49a9e16-6756-4431-9cc0-9cd52cf5d6a2-720-fragmented.mp4)
- 1280×720，30 fps，156,308,871 字节，time_base 1/15360，PTS 首帧 1014（0.066016 s）、步长 512；SHA-256 `add730ba29689ebf88b3b5109143d7992c9e321207c76c148ee1c2986b759685`。
- **Flurry of Blows+**：f2224（74.199349 s）卡面可读，f2256（75.266016 s）紫尾去右下。f2918（97.332682 s）Inner Peace 在 Wrath 中打出，抽 2 / 弃 10，读得到只在 Calm 时抽 3、否则进入 Calm 的条件。f2928 弃 11，Inner Peace 紫尾向右；f2936 可辨 Flurry 的牌角由右下回来，f2940（98.066016 s）抽仍 2、弃回 10，Flurry 放大左移，中上仍有另一条右向尾；f2944 卡名可辨，接入手牌并和 Miracle 重新排版；f2948 基本稳定，f2968 悬停时可读完整。f2936→2948 的可辨窗口约 400 ms，不等于引擎实际总时长。回手没有同等醒目的长弧，不能把离开的 Inner Peace 的紫弧反向套给它。

- **Tantrum+**：f928–944（30.999–31.533 s）可见牌名、指向 Spire Spear 的选敌线及随机回抽牌文字；f952–976 目标附近出现多次伤害反馈，牌仍在中间。f984（32.866016 s）牌已缩小旋转、左抽堆由 9 增至 10，同时有角色立柱状姿态反馈；f992–1000 紫弧向左下回抽牌堆、右弃堆维持 1，f1008 牌头和这条左弧已不可辨。画面证明这张牌回抽牌堆且不靠尾迹触发命中，随机插入的具体槽位只能由源码认定；不把随后另一张牌的右尾、命中火花及角色姿态立柱归给入堆尾。

## 其他片段

| 片源 | 观察与限制 |
| --- | --- |
| [Interface In Game：Clash/Player Turn 片源索引](https://interfaceingame.com/games/slay-the-spire/) | Clash f222–267：常规打出后暖色归堆弧，牌到堆后尾光仍短暂可见。不是独立转圈的四角星。 |
| [Interface In Game：Player Turn 原文件](https://interfaceingame.com/wp-content/uploads/slay-the-spire/slay-the-spire-player-turn.mp4) | f66–124 亮线右→左对应洗牌；正常左→手的小牌轨迹另计，不从这里推导统一抽牌长尾。 |
| [Steam Defect 原文件（Tempest+ 样本）](https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/646570/extras/0987db54b13ba1d6da13080e0354ddf0.mp4?t=1774015376) | 消耗先变暗冒烟，再出现暖红余烬；f84 约 (360,52)→f96 约 (377,36)，f99 未明确匹配。文件与 PTS 已从早期档案恢复，见 [元数据](archive/v1/evidence/video-metadata.json)；仍不从画面断言余烬自身旋转。 |
| [Steam：Silent 原文件](https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/646570/extras/525fee3b3fedadeaa101f2abbcf8ffca.mp4?t=1774015376) | f133 瓶先动；f144–145 左右出现另外的绿色卡尾；f149 目标受毒，f168–188 牌已不可见但瓶仍在动。仅说明同屏独立通道，不证明每个残影粒子归属。SHA-256 `ca0337730a3f6ec83889b6cd855f7a8569beecb5d351f5f8e7266f8e669dd108`。 |
| [Steam：Neow 原文件](https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/646570/extras/c3e25cbcf6569e255fd8ed9239216c57.mp4?t=1774015376) | f2–62 内可定位 Defend/Strike 两张牌原位碎裂（关键段 f44–62）。只能判定该剪辑的视觉；“永久从卡组移掉”需另外核对未经剪切的状态。 |

## 复测：以 Watcher 为例

```sh
curl -fL 'https://video.hardlimit.com/static/streaming-playlists/hls/7cf48381-9471-4629-a351-e14a788fcf40/634cc806-a0d4-4d9f-9c34-e3b542e09e94-720-fragmented.mp4' -o watcher.mp4
printf '%s  watcher.mp4\n' '57c80c84c7ff80d71e47a553b7353bd8d2be8e582cff613d70532e3fbb3548ca' | sha256sum -c -
ffprobe -v error -select_streams v:0 -show_streams -show_frames \
  -show_entries 'stream=width,height,avg_frame_rate,r_frame_rate,time_base:frame=best_effort_timestamp,best_effort_timestamp_time' -of json watcher.mp4 > watcher.pts.json
mkdir -p frames
ffmpeg -hide_banner -copyts -i watcher.mp4 -an \
  -vf "drawtext=text='f%{n} %{pts}':x=16:y=16:fontcolor=white:box=1:boxcolor=black@0.7,select='between(n,1956,1971)+between(n,1992,2064)+between(n,2070,2112)+between(n,510,570)'" \
  -fps_mode passthrough frames/watcher-%04d.png
```

标号图像的真实帧号看图内 f 值，不看输出文件顺序号。无 `fps`、视频速度变换、光流或补帧；如做拼图，只对已经标号的原帧排版。下载端若改码导致哈希不符，另立样本，不能硬沿用此表。

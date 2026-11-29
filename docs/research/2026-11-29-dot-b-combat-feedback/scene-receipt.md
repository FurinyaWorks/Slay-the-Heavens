# 整屏反馈实验与 STH 完整战斗实录

## 原版与原型

原版 Clash 为 Interface In Game 的 1920×1080 60 Hz 录像，见[原出处及帧号](combat-feedback/evidence/sts1-black-box.md)。两个独立审查确认：F193 人物/牌启动；F208 首次扣血；F209 开始移；F210 背景和 HUD 向右约 22–24 px；F212 过零；F214 复合画面约 98.2% 缩放，右边留出约 35 px；F216–218 再回弹，F224–225 回稳。不能归因于独立的纵向震轴，未测到可一致归因的全屏亮度闪白或镜头停住。原版镜像 viewport 源见 [ScreenShake.java](https://github.com/aeubanks/sts/blob/319009d5df0a82d9fb0f23cc22322286c6a87ec0/helpers/ScreenShake.java#L38-L61)。

后期对照使用静止底图与同一组 VFX 比较旧全局平移和正程横移、反程轻缩的试验。修改未增加已验证的瞬态峰值（12 个），不是 STH 生产画面。HUD 视觉层与真实输入区要独立核验，不能把屏幕停顿、打击停顿和玩法时钟混为一谈。

## STH 读回实录

- GIL 来源 `b44daff932a2a63c15b34bfbe5c70172b0441340`（旧 Hotfix，非当前版本），Build ID `8d05254f-fc75-4023-814c-d907c1b27116`，GIL SHA-256 `38ed135d9f01b182b6e41ce9908b6303dce8657569321abdbf6afb6e164033bf`。旧版逆读工具起初漏读 Stretch 枚举；仅修隔离逆读副本后复核 15,122 控件 / 388 Lua、逆读差异 0，原 GIL 没改。
- 沿用 [真实 GIL 读回战斗夹具](https://github.com/FurinyaWorks/Slay-the-Heavens/tree/33d7458e2e5c1134cf6931d5162f310244fa53b8/experiments/battle-stage-review)；启动夹具等真实转场遮罩退完再确认角色，准备 seed 42 五牌双史莱姆后撤掉启动包装。战斗、输入、数值和动效模块未修改。真实 BeyondSimulator 0.5.2 画面，1600×900，数值模拟步 60 Hz，静音。SDK 指针 Y 自底向上；Strike 从 `(635,140)` 拖至 `(1008,485)`；格挡用 Defend `(475,140)` 拖至 `(770,480)` 后点结束回合 `(1370,175)`。先等战斗开场横幅退出。镜头缓动、像素证据及正式运行时不可外推。
- 普通攻击：F255–283 连续 29 帧，F262 金色闪击，尖刺史莱姆 14→8，F264 可明确读到 8/14（卡面 F262–263 短暂遮血条）；能量 3→2，弃牌 0→1；固定背景/HUD 采样逐像素相同。
- 完全格挡：防御给 5 盾，尖刺史莱姆 F263 伤害日志为 0，F264 蓝盾/「格挡 5」，盾耗尽，HP 80/80；固定背景、顶栏采样未动。录制每两 tick 采样一次，不排除仅出现在未采样帧上的细微变化。原版对照为 Acid Slime，非同遭遇。
- 当前源码复核：`b44daff9` 与 `2bdee91d` 的 [飞牌接触](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/2bdee91dac30343e351bc2b85d69a97593a576fc/src/lua/abyss_feedback.lua#L505-L520)、actor painter、基础布局源码均字节相同；接触卡落点在 actor anchor 下 48 单位，名义大小 148×208、半缩放后仍高 104。实际 [HP 位移](https://github.com/FurinyaWorks/Slay-the-Heavens/blob/2bdee91dac30343e351bc2b85d69a97593a576fc/src/lua/abyss_battle_enemy_view.lua#L87-L117) 取动态几何，所以固定偏移不保证避让。此为源码延续，不是最新 GIL 复现。后续单独审查飞牌遮挡，不回改已做的 [稳态手牌阅读](https://github.com/FurinyaWorks/Slay-the-Heavens/pull/1033)，不改命中/能量/弃牌时序。

## 已交付文件身份（介质不入 Git）

| 文件 | SHA-256 |
| --- | --- |
| STH-Clash-整屏反馈对照.mp4 | `392271190daa404fffd8460db316c8777cffe238dc3f2dcb36fd1106cdc4edfd` |
| STH-战斗实录-普通攻击与全格挡.mp4 | `ef113334b0e8d6a25b0b12d4b830a1bc3bd68c785a812bbe0f17ea0a9da57ebb` |
| STS1-九个震屏与无震对照片段.mp4 | `04cdad0824dc1f9d1845443524428fe52761ecd3c18a1125fe455a10ac62282d` |

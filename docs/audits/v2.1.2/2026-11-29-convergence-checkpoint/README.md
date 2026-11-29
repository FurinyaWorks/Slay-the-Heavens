# v2.1.2 收敛检查点 — 发布 BLOCKED

记录时间：2026-11-29。此分支保存排查状态与可复核的证据索引，未合入 hotfix。**这里没有备份尚未上传的本地源码，也没有最终发布通过结论。**

## 当前源码与云端结果

- hotfix HEAD：`2bdee91dac30343e351bc2b85d69a97593a576fc`（#1178）。
- master：`d96c9f0d7958148ec1bb027f14a3214da81d06b4`，仍为 v2.1.1。
- #1179、#1180 已交付完整历史图与源码证据修复；原断言、完整 oracle 和预算保留。
- [Hosted Full 46258822566](https://github.com/FurinyaWorks/Slay-the-Heavens/actions/runs/46258822566) 测试的是此前的 `33d7458e2e5c1134cf6931d5162f310244fa53b8`，终态 **failure**。
- 已读取全部 34 个分片日志：33 failure、1 cancelled。POSIX 的 906 个计划 JS 文件中，771 通过、125 失败，10 个没有完成结果。失败文件数不等于游戏缺陷数。
- 全部 18 个 Windows 分片在测试前超过原 128 MiB checkout Git pack 限制。
- [Licenses 46258957579](https://github.com/FurinyaWorks/Slay-the-Heavens/actions/runs/46258957579) 在同一 `33d7458e` 上通过；它不是最新 HEAD 的凭证。

## 已确认的行为与容量问题

| 范围 | 实证 | 准确状态 |
|---|---|---|
| 原生缓存优化草稿 | 打开时激活失败或同 owner 原生状态漂移，可留下逻辑打开、实际不可见的牌组页；卡牌详情入口也受影响 | 本地已修，作者原入口和 root 四个独立原生探针通过；尚有 6 项质量棘轮阻断，未合入 |
| Tactical Badge，当前 2bdee 基线 | 空确认后队列仍暂停；非空确认进入错误 CardActions 分支并读取不存在的 choice.item | 5 行生产修复复用原 chooseDiscard 事务；原 Run/Host 及事务主回归通过，邻近检查、提交与独审未完成 |
| 容量组合诊断，#1178 前布局 | PC A 25 遗物、5 药水、10 手牌，在帮助／详情／牌组操作后 route + deck 活跃计数 5349，超过 5200；Mobile B/C 为 4168/3818 | 未修。上述快照不是最终布局或正式 GIL；所有实际 profile 仍须重测 |
| 同 Run 地图重入，容量组合草稿 | 原生 node/edge 激活回调关闭 route 后，旧同步继续 272/141 次 SetActive，epoch 未变 | 未修；最终父树仍停用，没有观察到前景重新打开 |
| 最新 #1178 静态错误 | abyss_game_ui_navigation_view.lua:122 使用未声明 minimal | 独立原文件回读确认；工程检查失败，尚未修 |
| 旧离线 P95 信号 | 牌组 130→204 ms、领奖回地图 50→130 ms | 原六轮明细未找回，根因未闭环；不能用调用量下降替代正式耗时证据 |

## 本地恢复入口

### 原生缓存第一片

- 工作树：`/workspace/scratch/aec6c3e6d3e5/sth-native-cache-slice`
- 分支：`fix/v212-native-cache-core`
- Base：`96a5a53ff1e6f58f97029effff8faaca34840112`
- 本地 HEAD：`f81f7c85d163f22a89989f2d4c6a2c063bec1974`
- Tree：`3d09f9c32af0506577984f315b8225b649006fb6`
- 381 路径读测清单 SHA-256：`99d5715a1c3d090bba19084416cad00d47db5eb18633eccc6863c2613c55e109`
- 原 card-quality-slots / sts-page-reveal 11/11；9 个守卫删除负控全部被拒绝；四组原生 profile 重放通过，暖开关新增控件 0；完整 engineering 通过。
- **精确 ratchet 仍失败 6 项，不能合入。** 等价提取还没开始。

### Tactical 最小修复

- 工作树：`/workspace/scratch/aec6c3e6d3e5/sth-native-page-owner`
- 分支：`fix/v212-tactical-choice`
- Base：`2bdee91dac30343e351bc2b85d69a97593a576fc`
- 4 个修改文件尚未提交；不是旧 Potion 图片的已交付提交。
- 原 Run 加新增回归 17/17，Host UI 5/5，原 rare-relics 4/4，run-choice-transactions 5/5。
- class-choice 的 LFS 实体待物化；card-selection-protocol、native-rupture-queue、syntax 最后调用未启动；工程被上述 minimal 错误阻塞。

### 其余排查

- 容量／地图组合工作树 `sth-quality-capacity` 仍是另一个未提交组合，不可当成缓存第一片的相同源码。
- root 的 CI 夹具后续片只完成 fetch；新分支创建未确认，尚未修改生产或测试。
- 历史 helper 接线及无损证据封装方案已经分析，未开始实施。完整 graph/trajectory 失败仍须逐项追溯，不能统一归为接线错误或刷新旧 oracle。
- 1043 个完整源码 fixture + 普通 JSON metadata 的本地 pack 模型减少 3,468,865 bytes；它是存储方案测量，**不是 Hosted 预算通过证据**。

## 环境阻塞与接续顺序

平台已返回 `No usable execution environment is available`。重新发出的只读命令也在进程创建前被拒绝，本地报告导出同时失败。已合入远端源码安全；尚未上传的本地代码必须从原工作区恢复，不能从本检查点假定已恢复。

恢复后先完成缓存棘轮、Tactical 独审与最新 minimal 静态错误，再处理地图重入及最新布局容量，保持原预算、完整图和所有有效负控。正式验收必须落到**同一最终 SHA、同一个实际有声 GIL**：

1. Hosted Full 和 Licenses；
2. 正式性能，包括要求的 Act II 场景和原阈值；
3. 严格同包 150 Runs 生命周期、旧 owner 与失败重试检查；
4. Owner 官方导入、启动、负载，以及 PC／手机整局、视觉交互和 AUD-11 真实触点验收。

未生成正式有声 GIL，未完成这些最终检查，没有发布、master 或 tag 操作。

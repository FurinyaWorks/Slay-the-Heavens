# 平台负载与正式候选验收

适用《杀戮原塔2》。日常代码可通过离线构建与配对宿主门禁集成；正式版本必须另过同候选官方验收。离线验证或 CI 通过均不代表可以发布。

## 平台硬约束与预算边界

| 约束维度 | 硬限 / 门线 | 口径与来源 |
|---|---|---|
| 官方关卡存档 | **≤ 20 MB**（超限禁止上传） | 官方编辑器面板读数（2026-10-30 截图确认）；项目内部 **16 MB 预警**、**19 MB 正式 RC 目标** |
| 官方服务器存档 | **≤ 3 MB**（超限禁止上传） | 官方编辑器面板读数，与关卡存档分别独立管理 |
| 官方正式发布活控件峰值 | **`P <= 2,000`** | 正式发布门线，须在真实官方客户端复核 |
| 原生 UI 单容器直接子控件 | **`<= 60`** | 客户端原生 UI 容器硬约束，静态构建与动态宿主双向检验 |
| 图像来源边界 | **`SetImage(Enum.ImageSource.StaticReference, id)`** | 仅限官方内置图库静态引用边界，不得引入越界运行时外部图片或绕过机制 |

- 静态计算/内存与动态异常在官方说明中属于推荐值/风险提示，存档超限则明确禁止上传；两者必须分别记录。工程上仍要求解决所有超标项方可放行，既不得将推荐值谎称为平台禁令，也不得通过提高负载需求档位掩盖问题。
- 2026-10-30 用户提供的官方编辑器截图（关卡 **8.96 MB / 20 MB**、服务器 **0.01 MB / 3 MB**、静态计算与静态内存正常）缺少原文件、候选 SHA/`buildId`、客户端版本与测量时间，仅保留为历史观测记录，不能用于任何新候选放行；上传进度图仅作辅助，网络传输量不参与容量结论；原始截图入库前须脱敏隐藏 UID。

## 性能与资源生命周期原则（Project Reborn）

Project Reborn（PR #1414，`5be2a56`）将客户端 UI 与渲染路径收口为以下三条核心约束：

1. **超薄静态壳 + 单活动页动态实例化 + 零留存浮层**：静态布局壳收口至 `S = 10`；页面级 UI 按 `retire -> confirmDestroy -> mount -> reveal` 严格顺序切换，确保同一时刻仅单活动页在线，杜绝标题/选角立绘与战斗页叠挂；暂停、牌库、遗物等浮层关闭即确定性销毁，不保留隐藏活实例。
2. **脏标记差量投影**：[`src/lua/app/session.lua`](../src/lua/app/session.lua) 维护分区脏位掩码（`Session.DIRTY`），由 [`src/lua/ui/controller.lua`](../src/lua/ui/controller.lua) 与各视图按脏区段触发刷新，[`src/lua/ui/projector.lua`](../src/lua/ui/projector.lua) 通过 `:GetChild` 路径缓存与 15 属性影子缓存过滤未变化属性，消除冗余原生 API 调用并将稳态空转（idle）写入抖动归零。
3. **活跃态按需 VFX 模板**：动态特效仅在活跃期由模板实例化并在播放结束时销毁，静止态保持 **0** 休眠控件（对照重构前 44 个常驻静态 VFX 控件）。

## 日常离线验证入口（`5be2a56`）

日常开发在隔离环境按以下真实入口验证构建、结构约束与离线配对宿主生命周期（不连接编辑器、不启动官方客户端）：

- `npm run build:bundle`：构建默认候选包（`ineffa=false`），产出布局/模板 JSON、打包 Lua、产物清单并执行排除审计。
- `npm run build:bundle:dual`：构建双角色候选包（`ineffa=true`），核验特性开启态下的模板、打包模块与排除审计。
- `npm run test:build`：校验编译打包正确性、单容器直接子控件 `<= 60` 硬限、构建清单一致性及未完成功能排除规则。
- `npm run test:host`：基于 Fengari MockHost 运行 [`tests/host/test-projector-userdata.mjs`](../tests/host/test-projector-userdata.mjs)、[`tests/host/run-phase1-gate.mjs`](../tests/host/run-phase1-gate.mjs) 与 [`tests/host/run-full-host-gate.mjs`](../tests/host/run-full-host-gate.mjs)，实测页面切换、高压战斗与非战斗峰值、确定性销毁及热路径原生调用/属性写入抖动。

## Project Reborn 可核查改造基线（五层严格隔离证据）

以下五类证据严格分层记录，**禁止跨层混用或互相替代**。

### 第 1 层：历史改造基线（`89cf642` / `8b6033b4` → `5be2a56`，PR #1414）

| 维度 | 改造前（`89cf642` / `8b6033b4`） | 改造后（`5be2a56`） | 说明 |
|---|---|---|---|
| 手写 Lua 源码 | `400 files / 72,169 LOC` | `32 files / 24,331 LOC` | 另含 `src/ui/spec.mjs`（`1 file / 1,197 LOC`） |
| 脚本与工具链 | `300 files / 50,182 LOC` | `9 files / 3,594 LOC` | — |
| 模块依赖图 | `64`-模块 SCC（含 `78` 处 `deferredImports`） | `40` DAG 模块 / `113` 条边 / `0` 环 | 无环单向依赖 |
| 测试资产（`tests/`） | `3,591` 个旧测试文件（已退役） | `24` 个文件 | 12 测试代码 + 11 Golden Replay JSON + 1 退役台账（见 [TEST_RETIREMENT_LEDGER.md](../tests/TEST_RETIREMENT_LEDGER.md)） |
| 语义保真（Golden Replay） | 基线行为快照 | `380 / 380` 语义检查点完全一致 | 黑盒规范化对拍 |
| 3 项隔离工作树研发基准题 | 生产改动 `14` 文件；`build + arch/DAG + verify` `31.06s` | 生产改动 `8` 文件（`-42.9%`）；验证 `13.64s`（`-56.1%`） | 同口径隔离任务对比 |

### 第 2 层：当前最新实现态（`5be2a56` 编译与打包产物）

| 离线构建指标（非官方存档大小） | 改造前基线 | Default（`ineffa=false`，`npm run build:bundle`） | Dual（`ineffa=true`，`npm run build:bundle:dual`） |
|---|---:|---:|---:|
| 静态壳控件 `S` | `4,580` | `10` | `10` |
| 模板控件 `T`（模板数） | `7,872` | `630`（28 个模板） | `637` |
| 设计期控件合计 `D = S + T` | `12,452` | `640` | `647` |
| 单容器最大直接子控件 `maxDirectChildren` | — | `33 <= 60` | `<= 60` |
| UI JSON 体积 | — | `207.9 KB`（`212,921 B`） | `210.3 KB`（`215,363 B`） |
| Packed Lua 体积（模块数） | — | `1,217.0 KB`（`1,246,249 B`，38 模块，已排除 `orbs.lua`） | `1,469.2 KB`（`1,504,446 B`，39 模块） |
| 总 Bundle 体积（产物数 / 排除审计） | — | `1,465,970 B`（42 产物，42/42 PASS） | `1,726,609 B`（43 产物，43/43 PASS） |

### 第 3 层：离线配对宿主验证（`npm run test:host`，Fengari MockHost）

离线宿主严格区分**稳态活控件 `L`** 与 **VFX/切换瞬时峰值 `P`**，并同时记录**非战斗页峰值**：

- **高压 10 手牌 3 敌人战斗（零美术图元削减）**（对照历史基线离线 Host 峰值 `9,266–9,511`）：

| 战斗场景 | Tier A（稳态 `L` / 瞬时峰值 `P`） | Tier B（稳态 `L`） | Tier C（稳态 `L`） |
|---|---:|---:|---:|
| `lumine_std3` | `L = 1,922 / P = 1,931` | `L = 1,802` | `L = 1,722` |
| `lumine_worst3x115` | `L = 2,006 / P = 2,015` | `L = 1,886` | `L = 1,806` |
| `ineffa_worst3x115`（+3 充能球） | `L = 2,089 / P = 2,098` | `L = 1,969` | `L = 1,889` |

- **非战斗页峰值**：
  - Title：`1,758`
  - Ineffa CharSelect：`1,773`
  - Geo CharSelect：`overallPeak = 2,167`（Default）/ `2,260`（Dual；含 1,600 前景图元 + 457 头像图标，进入战斗挂载前已确认销毁）
- **确定性销毁与容器上限**：`endingLive = 0`，`leakedDynamic = 0`，`maxDirectChildrenSeen = 60`。
- **热路径调用与写入抖动**：
  - `combat-turn`：Default `4,433 → 401` `nativeCalls`（`-91.0%`）、`12,281 → 91` `propertyWrites`（`-99.3%`）；Dual `634` `nativeCalls`（`-85.7%`）、`142` `propertyWrites`（`-98.8%`）。
  - `idle-300`：`1,500 / 6,900 → 0 / 0`（`-100%`）。

### 第 4 层：官方客户端与真实 MCP `.gil` 结果

- **状态：`UNKNOWN / NOT RUN`**。
- 尚未执行并留存同候选证据的项目包括：真实 `.gil` 装配、线上数值 `templatePrefabIds` 绑定、官方编辑器关卡/服务器存档 MB、官方客户端运行时 `P <= 2,000`、客户端/服务端 CPU 与内存、FPS、物理手机实机与联机走查。当前正式发布状态为 **`UNVERIFIED / 不得放行`**。

### 第 5 层：未验证结论与防误用红线

- **历史基线不授予新提交 PASS**：无论是 2026-10-30 旧编辑器读数（`8.96 MB / 0.01 MB`），还是 `89cf642`/`8b6033b4` → `5be2a56` 的历史改造对照，均不自动豁免任何后续提交或正式候选的实测要求。
- **严禁离线指标冒充官方验收**：离线控件数、JSON/Lua 字节数、Bundle 大小或 MockHost 调用降幅，**绝不等价于**、亦**严禁折算为**官方客户端 CPU、内存、FPS 或 `.gil` 存档 MB 降幅。
- **关注离线超门线场景**：离线 MockHost 下 `lumine_worst3x115`（Tier A `P = 2,015`）、`ineffa_worst3x115`（Tier A `P = 2,098`）及 Geo CharSelect（`2,167 / 2,260`）已高于 `2,000` 门线，正式 RC 必须在真实官方客户端与手机实测裁决，不得凭离线均值或常规场景放行。

## 正式 RC 官方验收要求

正式发布前必须冻结含音频和最终资产的同一正式候选（复用同一有声 `.gil`，见 [GIL-CANDIDATE.md](GIL-CANDIDATE.md) 与 [PUBLISHING.md](PUBLISHING.md)），并由具名审查者核对原始脱敏证据与候选身份：

- **候选身份绑定**：记录 `sourceCommit`、`buildId`、`candidateSha256`、`payloadDigest`、`clientVersion`、`reviewer`、`recordedAt`（带时区 ISO 时间）、`uidRedacted: true`、`loadTierUnchanged: true`，确保全部证据均出自同一干净冻结源码与同一最终 `.gil`。
- **存档容量核验**：分别记录官方编辑器面板的关卡存档（`<= 20 MB`，`16 MB` 预警、`19 MB` 内部 RC 目标）与服务器存档（`<= 3 MB`），附脱敏 PNG/JPEG 截图及原始文件 SHA256；单位严格沿用官方面板，不推断字节换算。
- **动态检测流程**：在千星沙箱中打开「窗口 → 负载检测」→ 开启负载测试 → 完整试玩覆盖下表全部场景 → 正常结束 → 取得自动导入的官方原始报告；试玩与查看报告期间不得关闭开关。须检查全部四类异常（不止看客户端 FPS）；因检测工具本身存在开销，须记录开关状态与工具影响，必要时补同条件无检测对照，但不得用无检测对照替代官方原始报告。

| 必检场景 / 维度 | 必须实际核实内容 |
|---|---|
| `staticGlobal` / `staticRegions` | 官方编辑器全局及全部区域静态计算/内存，无未解决超标，保留全区域视图与异常详情 |
| `clientCompute` / `clientMemory` | 客户端计算/内存异常页、峰值与处置 |
| `serverProcessor` / `serverMemory` | 服务器处理器/内存异常页、峰值与处置（保持目标人数配置并留证） |
| `combatPeak` / `complexHand` / `enemyEffectsConcurrency` | 真实高峰战斗、合法复杂手牌、敌人与特效并发，记录场景、峰值时刻及活控件表现 |
| `sceneTransitions` / `repeatedEntryExit` | 跨页面切换（含选角 → 战斗）与重复进入退出，观察控件/内存是否持续增长，记录次数、设备与时长 |
| `officialUpload` / `launchAndOperate` | 官方试玩校验上传、真实启动与可操作性，绑定本次启动日志/标记及截图，复用 [P0-SMOKE.md](P0-SMOKE.md) |
| `mobilePerformance` / `mobileInteraction` | 物理手机性能与触控实测，记录机型、系统、画质、时长与问题，严禁用 PC 结果推断手机 |

- 最终人工发布还须满足内容、P0 冒烟与发布资格检查，由 Owner 人工确认并操作；**平台负载验收 PASS 只是必要条件**。缺任一必检证据即标 `UNVERIFIED / BLOCKED`，禁止放行。

官方依据：[负载计算功能](https://act.mihoyo.com/ys/ugc/tutorial/detail/mho2hirgodxi)（复用已安装工具侧外部官方正文归档 `knowledge/official/guide/mho2hirgodxi.md`，非本仓库路径，用于核对静态/动态流程以及推荐值与禁止上传的区别；`20 MB / 3 MB` 数值来自官方编辑器面板截图确认）。

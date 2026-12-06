# 工程原则、架构变更与候选门禁

源码五层架构与单通道流水线见 [ARCHITECTURE](ARCHITECTURE.md)，AST DAG 与语义测试金字塔见 [ENGINEERING_QUALITY](ENGINEERING_QUALITY.md)，平台容量口径与官方实机负载验收见 [PLATFORM_LOAD](PLATFORM_LOAD.md)。本页沉淀 Project Reborn（`5be2a56` / PR #1414）确立的工程原则、架构变更协议、候选身份与 Feature Flag 规则，以及当前已知的接线阻塞。

## Project Reborn 工程原则（O2 & O3 沉淀）

1. **极简主义与真实需求驱动**：只为已确认的产品范围与千星平台约束写代码。历史教训表明，在 64 模块 SCC 与多代渲染叠加的旧基座上反复局部切碎重构，只会制造更多胶水层与维护债务；隔离验证后的一次性洁净架构切换才真正清除了偶然复杂度。
2. **数据驱动分离与单通道编译**：内容（`data/`、`data/reborn/`、`art/` JSON）与声明式 UI 规格（[src/ui/spec.mjs](../src/ui/spec.mjs)）完全独立于逻辑代码，经由 [scripts/compile.mjs](../scripts/compile.mjs) 单通道编译为纯 Lua 静态表与原生 UI JSON，杜绝手改生成物与多阶段隐式耦合。
3. **行为等价依靠归一化语义投影**：跨架构重写不得绑定内部私有表结构。Golden Replay 通过对未改动的旧基线录制真实操作流，并按归一化领域语义检查点（血量、格挡、手牌、状态、随机结果、房间流转）逐一断言，确保重构不改变玩法契约。
4. **结构性架构改革协议**：凡跨层重写或大范围替换，必须严格遵循五步协议：
   - **隔离实验**：在独立分支/工作树构建最小可行骨架，不污染 `develop`。
   - **快速证伪**：先验证最危险的平台硬约束（如 `userdata` 投影、≤60 子控件分批、销毁回收时序、真实包体裁剪）。
   - **同口径对标**：运行配对性能基准（`combat-turn` / `idle-300`）与 3 项隔离开发者基准任务，对比真实开发/维护/运行开销。
   - **独立只读对抗审查**：由未参与实现的只读会话按源码、DAG、负控测试与退役台账逐项挑刺。
   - **单轨收敛**：决策通过后彻底切至单轨并清理旧轨，**绝不长期并行维护双轨生产代码**。
5. **AI Agent 工程效率优先**：高内聚五层边界、单模块有界上下文、单一 `session` SSOT、零隐式 `deferredImports` 与约 3.2 分钟的全量 `npm test` 反馈闭环，使人和 AI 都能在最小编辑面内安全定位并验证改动。
6. **区分首日通用实践与项目专属约束**：
   - **Day-1 通用实践**：从第一天起执行单向依赖 DAG 门禁、数据与逻辑分离、编译期 Feature Flag 物理裁剪、归一化语义回放与自动化负控测试。
   - **STH / 千星专属约束**：Lua 5.3 `userdata` 控件句柄语义、两参数数值 `prefabId` 实例化、`SetImage(StaticReference, id)`、单容器 ≤60 直接子控件、`fontSize >= 14`、`ServerSignal` BGM/结算图、20MB 关卡 / 3MB 服务器硬限及 Windows 官方客户端实测取证。

## 关键架构变更

跨模块状态提交、依赖方向、公共命令或关键生命周期变更使用规约驱动开发（SPDD）。Backlog 任务 Canvas 使用 [Owner 原始 REASONS 七维与分级](specs/workflow/spdd-governance.md#reasons-canvas)，在 Entities 中明确核心实体的唯一状态 owner；重大决策在 `docs/plans/` 或 `docs/adr/` 留档并由任务引用。[任务 Canvas](TASK_EXECUTION.md#任务标题与正文)

- **依赖与边界验证**：任何跨层或依赖改动必须通过 `npm run check:dag` 与 `npm run check:dag:dual`（校验 `platform -> ui -> app -> domain -> content` 严格单向无环、零函数内 `require()`、零未解析依赖、零禁用延期标识符）。
- **行为与生命周期验证**：玩法状态机改动必须跑 `npm run test:domain` 与 `npm run test:replays`；UI 投影、资源生命周期或原生契约改动必须跑 `npm run test:host`（覆盖真实 Lua 5.3 `userdata` 投影、单活动页退场确认与 A/B/C 质量档位回滚）；构建或打包改动必须跑 `npm run test:build`（含负控测试）。
- **文档与测试同步**：规约、测试、门禁与 Backlog 随代码同步更新，禁止仅放宽断言或绕过门禁换取通过。

## 候选身份

离线候选由 `npm run build:bundle`（默认单角色）或 `npm run build:bundle:dual`（启用次要测试角色）经 [scripts/build-bundle.mjs](../scripts/build-bundle.mjs) 统一生成，输出独立 `bundle/` 目录与 `bundle-receipt.json`：

- **可审计离线身份**：`bundle-receipt.json` 记录配置 profile（`ineffaCharacter`、`saveEnabled`）、全量产物逐文件 SHA-256、UI 定义期统计（`S/T/D`、`maxDirectChildren`、`assertNativeUiCapacity`）、源码与打包双端 `dagCheck` 结果、编译期与全包 `exclusionAudit` 结果，以及打包压缩字节统计。
- **离线与官方身份隔离**：离线 `estimatedGilDelta` 仅按打包字节差估算，收据明确标记 `gilBinaryStatus: UNKNOWN / NOT RUN`；静态/离线通过不等于官方 `.gil` 导入、启动或设备验收通过。
- **官方副本铁律**：涉及真实 `.gil` 导入与试玩时，必须先复制源存档再交千星 MCP，全程保持 `MILIASTRA_ALLOW_LIVE_WRITE=0`，官方导入、启动日志、平台负载与实机截图按 [PLATFORM_LOAD](PLATFORM_LOAD.md) 独立绑定同候选身份取证。

## 候选 Feature Flag

未完成或实验性角色/功能通过 `--feature=<名称>=true|false` 在编译与打包期显式控制（当前活跃开关：`--feature=ineffa-character=true|false`，默认关闭，禁止在未批准的正式 RC 启用）：

1. **三段式物理裁剪（而非仅运行时隐藏）**：
   - **编译期（[scripts/compile.mjs](../scripts/compile.mjs)）**：开关关闭时跳过对应卡牌、遗物、药水、成就、立绘数据及 UI 槽位（[src/ui/spec.mjs](../src/ui/spec.mjs) 不挂载对应选角槽与充能球宿主）。
   - **打包期（[scripts/pack-lua.mjs](../scripts/pack-lua.mjs)）**：按 `-- @FEATURE_START:<flag>` / `-- @FEATURE_ELSE:<flag>` / `-- @FEATURE_END:<flag>` 裁剪代码块，物理排除专属模块（如关闭 `ineffa-character` 时排除 `domain/orbs.lua`），并用 `luaparse` 验证裁剪后 Lua 5.3 语法与 Token 语义完整。
   - **全包审计（[scripts/build-bundle.mjs](../scripts/build-bundle.mjs) 的 `runExclusionAudit`）**：扫描最终 `bundle/` 全部生成文件，发现未启用特性或永久排除范围（`silent`、`watcher`、`original_v4`、`corrupt_heart`、`act4`、`scaramouche`、`raiden`）的任意残留即非零失败。
2. **双态验证要求**：合入涉及开关的改动前，必须在同一基线上同时验证关闭态与开启态（`npm run build:bundle` + `npm run build:bundle:dual`、`npm run check:dag` + `npm run check:dag:dual`、`npm run test:build`、`npm run test:domain`、`npm run test:host`），验证产物清单、模块集合与运行行为均符合预期。
3. **生命周期收口**：满足转正或废弃条件后，沿原任务清理开关、`@FEATURE_*` 标记及过渡逻辑，不留死开关。

## CI 与交付

日常 PR 在隔离环境按影响运行对应验证（或全量 `npm test`），以实际 HEAD、BASE、合并树、命令输出与独立只读审查意见作为合入依据；合后按 [日常 PR 合入](CI.md#日常-pr-合入) 核对父提交与源码树。正式 RC 与官方实机验收按 [PLATFORM_LOAD](PLATFORM_LOAD.md) 与 [PUBLISHING](PUBLISHING.md) 另行取证，不以离线测试替代官方编辑器、手机或联机验收。

## 当前已知接线阻塞（仅记录，不越界修复）

`5be2a56`（PR #1414）完成核心代码与测试单轨切换后，以下两类外围接线仍处于待对齐状态，须在后续专项 PR 中分别收敛（当前涉及相关流程时按 BLOCKED 如实登记）：

1. **GitHub Actions 工作流引用已退役脚本**：`.github/workflows/{quality,quick-feedback,gil-build,performance-regression,licenses,release-backflow,release-proposal}.yml` 仍调用旧脚本或已删 npm 命令（如 `ci-impact.mjs`、`check-quality-ratchet.mjs`、`test-affected.mjs`、`test-lua.mjs`、`gil-candidate.mjs`、`runtime-baseline/*`、`check-license.mjs`、`release-metadata.mjs`、`check-release-backflow.mjs`）。
   - **最小修复方向**：在独立 workflow PR 中将日常质量/快速反馈工作流直接接线至 `npm test`、`npm run build:bundle` 与 `npm run check:guidance`，并按需精简或重建发布/许可证辅助脚本。
2. **Windows 千星 MCP `.gil` 装配器与真实 `templatePrefabIds` 绑定**：当前 [scripts/build-bundle.mjs](../scripts/build-bundle.mjs) 产出完整离线 `bundle/`，但 [src/ui/spec.mjs](../src/ui/spec.mjs) 中的 `templatePrefabIds` 仍为离线递增占位 ID（`10001+`），尚无将 Reborn 模板/Lua/结算与 BGM 节点图导入 `.gil` 副本并回写平台真实数值 prefab ID 的 Windows MCP 装配脚本（`gilBinaryStatus` 为 `UNKNOWN / NOT RUN`）。
   - **最小修复方向**：在独立工具链 PR 中实现副本隔离（`MILIASTRA_ALLOW_LIVE_WRITE=0`）的 Windows MCP `.gil` 导入器，将编辑器分配的真实 `templatePrefabIds` 注入 `content/ui_spec.lua` / `native_api`，并衔接官方读回、启动与 [PLATFORM_LOAD](PLATFORM_LOAD.md) 实测取证。

## 日志与UI迁移

旧版静态布局与 UI 迁移对比入口已随 Project Reborn（`5be2a56`）退役；当前单通声明式 UI 规格、离线宿主合同与待补 Windows MCP `.gil` 接线见 [PLATFORM_LOAD](PLATFORM_LOAD.md) 与 [当前已知接线阻塞](#当前已知接线阻塞仅记录不越界修复)。

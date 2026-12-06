# 工程质量门禁与测试体系

本页定义 `5be2a56`（PR #1414）单轨切换后的现行工程质量门禁：以**编译期 AST 架构硬门禁 + 轻量高信号语义测试金字塔**取代旧版重型 Luacheck/CC15 棘轮体系。源码五层边界见 [ARCHITECTURE](ARCHITECTURE.md)，工程原则与候选身份见 [ENGINEERING](ENGINEERING.md)，官方平台负载与实机验收见 [PLATFORM_LOAD](PLATFORM_LOAD.md)。

## 质量门禁与测试金字塔

全量离线门禁入口为 `npm test`（单次完整执行约 3.2 分钟），顺序执行指引审计、构建负控、双态 AST DAG、全领域单测、Golden Replay 语义等价与 Host 生命周期/性能门禁：

| 门禁层 | 命令 | 校验范围与量化基线 |
| --- | --- | --- |
| **指引与链接审计** | `npm run check:guidance` | 校验 `AGENTS.md`（≤80 行 / ≤5,000 字符）、`CLAUDE.md`、`.cursor/rules/miliastra.mdc` 的预算、本地链接/标题锚点、`package.json` 命令有效性及 PR 切片规则 |
| **AST DAG 架构门禁** | `npm run check:dag`、`npm run check:dag:dual` | 基于 `luaparse` 解析 `src/lua/` 与生成 `content/`（及 `build-bundle.mjs` 打包后目录），强制执行五层单向依赖 `platform -> ui -> app -> domain -> content`：**40 模块、113 边、0 环、0 逆向跨层、0 函数内延迟/动态 `require()`、0 未解析 `require()`、0 禁用延期标识符** |
| **构建、容量与裁剪负控** | `npm run test:build`（`tests/build.test.mjs`） | **7/7 用例**：默认（`ineffa-character=false`）与双角色（`true`）完整打包、静态壳 `S <= 12` 与定义期守恒 `D === S + T`（`640` / `647`）、`assertNativeUiCapacity`（含 >60 子控件与 `fontSize < 14` 负控）、DAG 负控（环/逆向/延迟/未解析/禁用词）、排除审计负控、Lua 5.3 Token 恒等压缩与 `mock_host.lua` / 默认 `domain/orbs.lua` 物理排除及打包后 Fengari 冒烟 |
| **全领域单元测试** | `npm run test:domain` | **701/701 断言**（默认 346 + 双角色 355），覆盖全部 **60/60** Act 1–3 敌人（含 `jaw_worm_hard` 与 `snake_dagger`）、49 个事件 + 多阶段 Neow、150/159 遗物、33/36 药水、132/207 卡牌、16/19 成就与进阶 A0–A14 |
| **Golden Replay 语义等价** | `npm run test:replays` | **11/11 场景**（Phase 1 6 场 + Phase 2 5 场）、**363/363 命令**、**380/380 归一化语义检查点**，直接对齐未改动 `origin/develop` 基线录制结果 |
| **Host 生命周期与性能门禁** | `npm run test:host` | **512/512 断言**（Phase 1 180 + Full-Product 332，覆盖默认与双角色），含配对 `combat-turn` / `idle-300` 热路径基准、单活动页退场确认、A/B/C 档位 OOM 回滚、零常驻覆盖层、BGM `ServerSignal` 矩阵、结算与 `OnDestroy` 清理，外加真实 Lua 5.3 `userdata` 投影器与原生契约测试（`tests/host/test-projector-userdata.mjs`） |

日常小改动可先跑 `npm run test:related`（执行 `test:build` + `test:domain` + `test:replays`）；涉及 UI/Host/生命周期改动时必须补跑 `npm run test:host` 或全量 `npm test`。

## 测试退役与反作弊纪律

为避免“删除旧测试导致覆盖暗降”，PR #1414 对全部退役用例建立了逐类可追溯映射，见 [TEST_RETIREMENT_LEDGER](../tests/TEST_RETIREMENT_LEDGER.md)：

- **精确盘点**：退役绑定旧平铺 `src/lua/abyss_*.lua`、旧 Python 管线与延期范围的 **3,591 个旧文件**，收敛为 **24 个活跃文件**（12 个测试代码文件 + 11 个 Golden Replay JSON + 1 份退役台账）。
- **零削弱红线**：不得删减或放宽既有领域规则、归一化语义检查点、容量/生命周期契约或负控失败断言；任何规则有意变更必须同步更新规约与对照测试并经独立只读评审确认。
- **负控必验**：架构、容量与排除审计门禁均保留对应负控用例，确保违规代码确实以非零退出失败，防止门禁空转。

## 增量质量棘轮

> **已退役（PR #1414 / `5be2a56`）**：旧版基于 Luacheck 1.2.0、CC ≤ 15 局部圈复杂度上限、7 个重点监控模块行数基线与 `scripts/check-quality-ratchet.mjs` 的增量棘轮机制已随旧平铺架构一并退役，现由上文[质量门禁与测试金字塔](#质量门禁与测试金字塔)的 AST DAG 门禁与语义测试套件取代。保留本标题锚点以兼容历史文档引用。

### 历史机制失灵复盘（O3 教训）

旧版局部复杂度上限（CC15）与机械增量棘轮在实践中产生了显著反效果：

- **诱导无意义微切片**：为满足单函数 CC ≤ 15 与单模块行数增量限制，代码被机械拆碎为 ~400 个平铺文件与海量薄封装 helper，反而割裂业务内聚与上下文可读性。
- **纵容核心循环债**：依赖检查允许 78 处 `deferredImports` 延迟导入白名单，使底层 64 模块强连通分量（SCC）长期存续，仅在表面数字上呈现“门禁全绿”。
- **拖垮验证吞吐**：围绕旧平铺结构叠加的数千微测试与重型静态/变异/覆盖采集管线将完整串行 CI 拖至约 6.15 小时，极大抑制了架构修复意愿。

因此，Reborn 放弃局部圈复杂度微管，改用**全局无环五层 DAG + 单通道编译裁剪 + 归一化语义回放 + 真实 `userdata` Host 契约**作为质量防线：只卡住真正破坏可维护性与平台稳定性的结构红线，把完整反馈压缩到分钟级。

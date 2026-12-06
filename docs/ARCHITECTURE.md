# 架构与构建导航（Project Reborn）

当前任务与验收进度查 Backlog。产品范围见 [SCOPE](SCOPE.md)，平台工具和输入协调见 [TOOLCHAIN](TOOLCHAIN.md)，离线容量口径与正式官方负载验收见 [PLATFORM_LOAD](PLATFORM_LOAD.md)，DAG 与语义测试门禁见 [ENGINEERING_QUALITY](ENGINEERING_QUALITY.md)。本页记录 `5be2a56`（PR #1414）单轨切换后的五层架构、状态所有权、单通道编译流水线与历史膨胀复盘。

## 五层严格单向 DAG

源码位于 [src/lua/](../src/lua/)，生成内容位于 `build/reborn/lua/content/`。全库按严格单向依赖分层：

```text
platform (4) -> ui (7) -> app (6) -> domain (15) -> content (8 generated)
```

- **全图规模**：**40 模块、113 条依赖边、0 环、0 逆向跨层依赖、0 函数内延迟/动态 `require()`**，由 [check-dag.mjs](../scripts/check-dag.mjs) 基于 `luaparse` AST 强制校验。
- **生产裁剪**：打包阶段排除离线测试宿主 `platform/mock_host.lua`；默认配置（`ineffa-character=false`）额外排除 `domain/orbs.lua` 与 `-- @FEATURE_START:ineffaCharacter` 代码块，正式包为 **38 模块**（双角色配置 **39 模块**）。

| 层级 | 目录与模块 | 核心职责与 SSOT 所有权 | 严禁边界 |
| --- | --- | --- | --- |
| **platform (4)** | [src/lua/platform/](../src/lua/platform/)：`entry`、`native_api`、`viewport`、`mock_host` | 最薄千星平台适配层。`entry` 作为组合根装配依赖；`native_api` 封装两参数数值 `prefabId` 实例化（`InstantiateClientUIControl(prefabId, parent)`）、`SetImage(StaticReference, id)`、`ServerSignal`（BGM 队列与胜负结算）及可选 `saveAdapter`；`viewport` 负责视口适配；`mock_host` 仅供离线 Host 测试，不入生产包 | 不写业务规则；错误不静默吞掉 |
| **ui (7)** | [src/lua/ui/](../src/lua/ui/)：`projector`、`resource_mgr`、`controller`、`view_{menu,battle,map,node}` | 声明式投影与唯一资源生命周期 owner。`projector` 缓存 `:GetChild` 路径并对 15 项可变 UI 属性做脏检查（兼容真实 Lua 5.3 `userdata`）；`resource_mgr` 独占全部控件/美术/特效槽位，执行单活动页 `retire -> confirmDestroy -> mount -> reveal`、原子 A/B/C 质量档位切换与失败回滚、零常驻覆盖层（Pause/Deck）、仅激活期创建的动态 VFX，以及遵守 ≤60 直接子控件上限的 2D 图元分批实例化；`controller` 与 `view_*` 只消费只读 ViewModel 并派发类型化命令 | 零 `platform/` 直接导入（原生 API 由入口注入）；不直接修改 `domain/` 状态 |
| **app (6)** | [src/lua/app/](../src/lua/app/)：`session`、`commands`、`vm_{menu,battle,map,node}` | 单一 SSOT 会话编排与只读投影。`session` 持有屏态状态机（`menu/char_select/map/battle/node/deck/settled`）、脏区位掩码及条件存盘/结算钩子；`commands` 提供统一类型化命令入口；`vm_*` 将 `session`/`domain` 状态投影为只读视图模型 | 不导入 `ui/` 或 `platform/`；`vm_*` 严格无副作用 |
| **domain (15)** | [src/lua/domain/](../src/lua/domain/)：`run`、`combat`、`actor`、`cards`、`effects`、`enemy_ai`、`events`、`rooms`、`relics`、`potions`、`orbs`、`achievements`、`rng`、`event_bus`、`action_queue` | 纯 Lua 5.3 玩法规则引擎（Act 1–3、A0–A14、Java 兼容 `XorShift128` RNG）。优先级 `event_bus` + 统一 `action_queue` 彻底替代旧版 64 模块强连通分量；`orbs` 仅在启用 `ineffa-character=true` 时进入生产包 | 零 UI、零平台全局依赖；纯规则可确定性回放 |
| **content (8)** | `build/reborn/lua/content/`：`data_cards`、`data_enemies`、`data_relics`、`data_potions`、`data_events`、`data_rules`、`data_art`、`ui_spec` | 由 JSON SSOT 编译生成的纯静态 Lua 数据表，作为唯一运行时内容与 UI 规格真相源 | 零运行时逻辑、零反向依赖、禁止手改生成物 |

## 单通道声明式构建流水线

所有生成物均输出至本地忽略目录 `build/reborn/`（双角色在 `build/reborn/ineffa/`），修改须回到上游 JSON / JS 源并重新编译：

| 入口 / 脚本 | 输入源 | 职责与输出 |
| --- | --- | --- |
| [src/ui/spec.mjs](../src/ui/spec.mjs) | 主题与 Feature Flag | 声明式生成超薄静态根壳（`S <= 12`，零常驻页面）及页面/覆盖层/卡牌/怪物/VFX/2D 图元模板；内置 `assertNativeUiCapacity`（≤60 直接子控件、`fontSize >= 14`、有效图像资源 ID） |
| [scripts/scene-art.mjs](../scripts/scene-art.mjs) | 场景与立绘 JSON | 生成 Act 1–3 章节战斗场景图元行与已批准的选角立绘几何数据 |
| [scripts/compile.mjs](../scripts/compile.mjs)（`npm run build:data` / `npm run build:ui`） | `data/`、`data/reborn/`、`art/` JSON + `src/ui/spec.mjs` | 单通道编译 8 个 `lua/content/*.lua`、`ui/game-ui.json`、`ui/game-ui-templates.json`、`manifest.json`，并执行内容计数校验与编译期排除审计 |
| [scripts/check-dag.mjs](../scripts/check-dag.mjs)（`npm run check:dag` / `check:dag:dual`） | `src/lua/` + 生成 `content/`（或打包目录） | AST 校验五层方向、0 环、0 延迟/未解析 `require()`、0 禁用延期标识符 |
| [scripts/pack-lua.mjs](../scripts/pack-lua.mjs)（`npm run pack:lua`） | `src/lua/` + `content/` | 裁剪 `-- @FEATURE_START:` 块、压缩源码与纯字面量数据表，用 `luaparse` 校验 Lua 5.3 Token 语义一致并排除 `mock_host.lua`（及默认 `domain/orbs.lua`） |
| [scripts/build-bundle.mjs](../scripts/build-bundle.mjs)（`npm run build:bundle` / `build:bundle:dual`） | 串联 `compile -> assertNativeUiCapacity -> check-dag -> pack-lua` | 组装 `bundle/`（含 `game-ui*.json`、`lua/`、`settlement-graph.json`、`bgm-manifest.json`），对源码与打包产物双向跑 DAG 与全包 `runExclusionAudit`，输出带逐文件 SHA-256 的 `bundle-receipt.json` |

> UI 静态/模板/定义期控件口径（`S/T/D`）与官方 20MB 关卡 / 3MB 服务器实测要求见 [PLATFORM_LOAD](PLATFORM_LOAD.md)；离线字节差仅作估算，不替代官方导入读数。

## 旧架构膨胀根因复盘（O3 教训）

旧版平铺 `src/lua/abyss_*.lua` 在长期迭代中膨胀至 ~400 模块，根因在于**混淆了本质复杂度与偶然复杂度**：

- **本质复杂度（不可消减）**：STS1 Act 1–3 完整战斗/局内规则与确定性随机流，叠加千星平台刚性约束（`SetImage(StaticReference, id)`、单容器 ≤60 直接子控件、字号 ≥14、20MB 关卡与 3MB 服务器存储硬限、移动端显存与帧耗时预算）。
- **偶然复杂度（历史堆叠）**：
  1. **隐性循环泥潭**：64 模块强连通分量（SCC）被 78 处 `deferredImports` 延迟导入白名单掩盖，而非通过事件总线与单向队列解耦。
  2. **范围泄漏入包**：32 个延期功能模块（如未开放职业/V4/Act 4）滞留于源码树并随 RC 一起打包，持续放大包体与维护面。
  3. **多代渲染与多头生命周期**：5 代以上渲染路径叠加、10 个分散的资源/控件所有权节点，叠加 71 个 UI 模块直接写回领域状态，导致销毁残留、重复遍历控件树与高频无意义属性写入。

Reborn 通过单轨五层 DAG、`event_bus + action_queue`、单一 `session` SSOT、单一 `resource_mgr` 与脏检查 `projector`，将偶然复杂度清零并由自动化门禁持续锁定。

# 项目协作

《杀戮原塔2》是原神千星奇域 UGC。先核对用户目标、最新目标分支、已有任务和在途 PR；复用相关成果，在独立短分支交付可单独验证的切片。保护他人的提交、脏工作树和唯一证据。

旧 `release/v2.0.0` 已冻结。本版修复在 `develop` 集成，紧急 Release Hotfix 沿用现有发布通道。

## 按任务查阅

| 要做的事 | 入口 |
| --- | --- |
| 认领任务、核对依赖或准备 PR | [任务执行](docs/TASK_EXECUTION.md#开始任务)；[分支收口与 WIP](docs/BRANCH_LIFECYCLE.md) |
| 重构状态归属、依赖或关键生命周期 | [REASONS 规约与验收](docs/ENGINEERING.md#关键架构变更) |
| 修改玩法、UI、数据或构建 | [模块与生成物](docs/ARCHITECTURE.md)；[产品范围](docs/SCOPE.md) |
| 定位故障、选择验证或使用平台工具 | [工具任务索引](docs/TOOLCHAIN.md#工具任务索引)；[工程与候选证据](docs/ENGINEERING.md) |
| 独立评审、CI 或合并 | [PR 自动合并准入](docs/CI.md#pr-自动合并准入) |
| 修改美术、角色方案或数值 | [角色生产规范](docs/design/characters/PRODUCTION.md)；[当前 UI 参考](docs/design/UI_REFERENCES.md)；[UI 规范](docs/design/UI_DESIGN.md) |
| 核对 v2 来源、实机验收或发布 | [v2 候选交接](docs/versions/V2-RELEASE-HANDOFF.md)；[发布](docs/PUBLISHING.md)；[平台负载](docs/PLATFORM_LOAD.md) |
| 查工程护栏或维护指引 | [规则与验证入口](docs/AGENT_GUIDANCE.md) |

按当前任务选择入口。阈值、测试集合和线上保护分别以仓库可执行配置、测试及实时 GitHub Rulesets 为准。保持现有质量门槛与断言，合并按实际 HEAD、BASE 和独立评审证据交付。

## SPDD 规约

- 工程规约按需存放于 `docs/specs/`。查阅 [SPDD 治理](docs/specs/workflow/spdd-governance.md)。
- 修改已有模块前，查找相关规约与真实源码。
- Standard / Full 任务有长期设计知识时入库。Lite 默认不新建。
- 需求和设计变化先明确意图，实施后按语义变化同步相关规约。
- 代码反映实现事实，规约记录批准的设计意图。发现冲突先核实原因。
- 独立评审按需核对相关规约、源码与验证证据的一致性。

## 开始与交付

- 三仓库共用 Backlog。新功能、重构、实验及技术探针必须在 Fork 开发，日常修复、测试、性能和文档默认在 Fork。Fork A 优先开发与 Fast，Fork B 优先高风险 Full。开工经现有切片检查核对分支和远端，从最新 `origin/develop` 建独立工作树。成熟且通过必要验证的精确提交才能同步到主仓短分支。分流与例外见 [任务执行](docs/TASK_EXECUTION.md#fork-first-开发) 和 [CI](docs/CI.md#三仓库按需验证)。
- 每次会话先运行 `backlog instructions overview`；创建、执行、收口前分别读对应的 `backlog instructions task-creation`、`backlog instructions task-execution`、`backlog instructions task-finalization`。任务与里程碑只用 Backlog CLI 修改，先查重；负责人沿用 Furinya，任务正文用简洁中文，技术证据放对应附件。 内部单人多agent事项只进Backlog；GitHub Issues保留给外部协作和公开反馈，既有内部Issue迁入后关闭并保留来源链接。
- 自主认领前按 [任务执行](docs/TASK_EXECUTION.md#开始任务) 检查范围、审批与依赖。
- 在现有 Backlog 任务正文（Canvas）登记 `Builder`（施工者）和 `WriteScope`（文件或明确路径），同一文件同一时间由一位施工者负责。换手先在原任务确认范围，再复用已有成果。研究中断时沿原研究记录交接范围、已核实结论和出处、待验证项、下一步与接续位置，并从原任务链接该记录。
- 网页规划可用 GPT 或 Gemini，UI 和原型施工优先 Gemini，核心玩法和复杂工程优先 Codex，按任务表现调整。独审交给与施工独立的只读会话，本地 Headless 与云端独审择一。准入证据和复审边界见 [CI](docs/CI.md#现有云端独审与-actions-门禁)。
- **产品优先、工程按需**：M7已归档，只在M8/M9实际功能、稳定性、容量或CI门禁受阻且有证据时实施最小架构修复；质量棘轮照常拦截新增债务，不为清零旧CC/SCC/Fan-out自主开工。按[工程移交](docs/backlog-details/M7-PRODUCT-FIRST-HANDOFF-20261113.md)追踪未验AC。
- 开工先核对任务、同范围分支、PR 和脏文件。旧分支取证和接续见 [2.0 重建交接](docs/versions/V2-RELEASE-HANDOFF.md)。用 Conventional Commits，正式 PR 从主仓短分支指向 `develop`。可信协调者核实真实独立会话，以原生 COMMENTED Review 绑定 HEAD、BASE 和合并树。用 `npm run merge:auto -- <PR> <GitHub-Review-ID>` 挂起，经 Required Checks、严格基线和原生队列 Full 后 squash。暂停用同一入口 `--pause` 并读回。master 只接发布，release 从 develop、hotfix 从 master 切出。每次合入 master 后通过 [回流 PR 和祖先检查](docs/PUBLISHING.md#release-与-hotfix-回流结项)完整回流 develop，再结项。主仓集成和发布见 [CI](docs/CI.md)。不恢复旧任务锁。
- **先分支、后 PR**：实现与基本验证完成、明确审批已取得、依赖已落地并可评审合并后才提 PR。任务占位、HOLD 和长期探索留在 Backlog；不成熟的既有 PR 关闭并保留分支/来源。Draft 用于 Owner 明确要求的提前协作评审或冻结留痕，具体收口见[任务执行](docs/TASK_EXECUTION.md#pr-生命周期)。
- 所有 AI 提交后按[异步交接](docs/CI.md#异步交接与失败对账)记录一次精确 CI 身份，沿用已接入的 GitHub 回调。成功静默，只报告当前真实失败，禁止守候或轮询 CI。
- 在支持收工 hook 的环境中，所有主、子 Agent 用 hook 自动运行项目声明的必要轻量检查，包括适用的类型检查、静态检查和定向单元测试。Codex 对主 Agent 用 `Stop`，对子 Agent 用 `SubagentStop`。全部通过时 hook 零输出。失败时阻止本次结束，仅将精简错误带回上下文，修复后重跑。
- 任务收尾按 [分支生命周期](docs/BRANCH_LIFECYCLE.md#分支出口agent-的最小收口协议definition-of-done) 选择 DELIVERED_VERIFIED / SUPERSEDED / FROZEN / DISCARDED，记录固定 SHA、继任者、责任人和证据；仅入队或已关闭 PR 不等于交付。合并后核对分支没有新工作，保留可恢复历史并清理自己的干净工作树和分支；脏树与独立提交保留。每日云端巡检只发现未收口异常，不代替执行 Agent。版本与不可移动的注释 Tag 按 [PUBLISHING](docs/PUBLISHING.md)，不自动发版或创建归档 Tag。

## 授权与验收边界

- 产品范围、数值、账号等级及平台限制按 [SCOPE](docs/SCOPE.md) 和已批准方案执行，有变更先获 Owner 授权。保持 [LICENSE](LICENSE) 及第三方素材各自的授权。
- 占用用户桌面输入、抢焦点或切前台前，说明应用、目的、开始时间与预计时长，取得当轮明确授权。窗口内仅一个执行者操作。用户收回控制、操作中或到期即停止输入和重试并告知已归还。
- 使用千星 MCP 前按 [工具链](docs/TOOLCHAIN.md) 读取技能和平台资源，保持 `MILIASTRA_ALLOW_LIVE_WRITE=0`，只写存档副本。正式发布由 Owner 确认并人工操作。
- 分别报告源码验证、候选写入与读回、官方导入、当前 ready 和设备实测。实机使用同一候选身份与当前日志，自动试玩显式开启 `clientScriptLog: true`。RC 按 [负载证据合同](docs/PLATFORM_LOAD.md) 逐项核对同候选官方容量、静态/动态负载、上传启动及手机实测，缺项保持待验。

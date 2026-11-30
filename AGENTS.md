# 项目协作

开工先运行 `backlog instructions overview`，核对目标分支、任务归属和在途 PR。沿用已有切片，保护他人的提交、工作树和证据。

- [认领、分仓开发与 PR](docs/TASK_EXECUTION.md) · [合后收口](docs/BRANCH_LIFECYCLE.md)
- [跨 Agent 接手、查重与分仓验证](docs/CI-PREFLIGHT.md#跨-agent-快速接入)
- [独立评审、CI 与合并](docs/CI.md#pr-自动合并准入)
- [玩法与模块](docs/SCOPE.md) · [架构](docs/ARCHITECTURE.md) · [工程规范](docs/ENGINEERING.md)
- [工具与验证](docs/TOOLCHAIN.md#工具任务索引)
- [角色生产](docs/design/characters/PRODUCTION.md) · [UI 参考](docs/design/UI_REFERENCES.md) · [UI 规范](docs/design/UI_DESIGN.md)
- [候选交接](docs/versions/V2-RELEASE-HANDOFF.md) · [发版](docs/PUBLISHING.md) · [实机验收](docs/PLATFORM_LOAD.md)
- [授权边界](docs/AGENT_GUIDANCE.md#协作与授权边界) · [指引维护](docs/AGENT_GUIDANCE.md)

未经授权，不操作用户桌面、不写线上存档、不发布。正式验收以当前配置、分支保护和对应候选的实际证据为准。

## SPDD 规约

- 工程规约按需存放于 `docs/specs/`。查阅 [SPDD 治理](docs/specs/workflow/spdd-governance.md)。
- 修改已有模块前，查找相关规约与真实源码。
- Standard / Full 任务有长期设计知识时入库。Lite 默认不新建。
- 需求和设计变化先明确意图，实施后按语义变化同步相关规约。
- 代码反映实现事实，规约记录批准的设计意图。发现冲突先核实原因。
- 独立评审按需核对相关规约、源码与验证证据的一致性。

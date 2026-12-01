# 项目协作

《杀戮原塔2》是原神千星奇域 UGC。日常 PR 指向 `develop`，从最新主仓基线切出短分支。任务状态记入 Backlog，长期设计记入 SPDD。主仓合入后自动删除短分支。两份 Fork 仅保留与主仓对齐的 `develop`，作为冷备。

| 任务 | 入口 |
| --- | --- |
| 认领与交付 | [任务执行](docs/TASK_EXECUTION.md) · [分支收口](docs/BRANCH_LIFECYCLE.md) |
| 设计与实现 | [SPDD](docs/specs/workflow/spdd-governance.md) · [架构](docs/ARCHITECTURE.md) · [产品范围](docs/SCOPE.md) |
| 测试与独立评审 | [工程检查](docs/ENGINEERING.md) · [CI](docs/CI.md) |
| 美术与 UI | [角色生产](docs/design/characters/PRODUCTION.md) · [UI 参考](docs/design/UI_REFERENCES.md) |
| 千星平台、桌面或实机 | [工具链](docs/TOOLCHAIN.md) · [候选身份](docs/ENGINEERING.md#候选身份) · [平台负载](docs/PLATFORM_LOAD.md) |
| 发版或生产回流 | [发布](docs/PUBLISHING.md) · [候选交接](docs/versions/V2-RELEASE-HANDOFF.md) |

使用 Backlog CLI 时读取对应的 `backlog instructions`。运行千星 MCP 前读取工具链，保持 `MILIASTRA_ALLOW_LIVE_WRITE=0` 并仅写存档副本。桌面操作须取得当轮授权。定向验证复用现有 Codex Stop / SubagentStop。

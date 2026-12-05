# 项目协作

《杀戮原塔2》是原神千星奇域 UGC。日常从主仓最新 `origin/develop` 建隔离短分支，通过同仓 PR 集成。`master` 只接发布，Release/Hotfix 按[发布操作单](docs/PUBLISHING.md)回流。先核对用户目标、目标分支、在途 PR 与任务，保护他人工作树、唯一证据和已有成果。

- [任务与 Backlog](docs/TASK_EXECUTION.md#开始任务)说明认领、审批和切片。维护任务时先读 `backlog instructions overview`，通过 Backlog CLI 更新已有 Canvas、Builder、WriteScope 和验收证据。
- [SPDD](docs/specs/workflow/spdd-governance.md) 和 [REASONS 与架构约束](docs/ENGINEERING.md#关键架构变更)用于跨模块状态、依赖和生命周期改动。[架构](docs/ARCHITECTURE.md)、[范围](docs/SCOPE.md)、[设计参考](docs/design/UI_REFERENCES.md)和[角色生产](docs/design/characters/PRODUCTION.md)约束相关改动。
- 保持有效断言与原有[质量棘轮](docs/ENGINEERING_QUALITY.md)。未完成功能沿用[候选 Feature Flag](docs/ENGINEERING.md#候选-feature-flag)，分别验证同一候选的启用和关闭配置，检查正式包清单及生成物确实排除未完成功能与专属资源。
- 选用官方音效、贴图、BGM 或 UI 特效 ID 前先用 [ugc-asset-search](.codebuddy/skills/ugc-asset-search/SKILL.md) 检索核对，禁止臆造编号，且 2D UI 特效只查 `Public/UIVfx` 并在 `data/presentation/ui_theme.json` 登记。

## 隔离环境验证

| 需要验证 | 现有入口 |
| --- | --- |
| 安装 | Node.js ≥22，正式工具链用 24.18.0。运行 `npm ci --ignore-scripts`；需要 Python/Pillow 或 Luacheck 时见[工具链](docs/TOOLCHAIN.md#工具任务索引)。 |
| 文档、配置、接线 | `git diff --check <BASE> HEAD`、`npm run check:guidance`，并运行改动入口相关的定向检查。 |
| Lua 构建与定向回归 | `npm run build:data`、`npm run build:ui`；运行 `node --test tests/<相关文件>.test.mjs`。用 `npm run test:related -- --plan --base <BASE>` 查看选测和准备步骤。离线模拟可在生成数据和 UI 后运行 `node scripts/map-ui-layout.mjs` 和 `node scripts/test-lua.mjs tests/lua/<相关夹具>.lua`，媒体相关夹具按[选测说明](docs/CI-FAST.md)准备实际素材。 |
| 架构、语法与风险扩大 | Lua 改动按[质量棘轮](docs/ENGINEERING_QUALITY.md#增量质量棘轮)用实际 BASE/HEAD 验增量；按风险选用语法、架构或工程检查。 |

## 合入与发布

- 在 Codex Cloud、Dot VM 等隔离环境按影响验证。记录 PR HEAD、实际 BASE、合并树、命令及结果。由独立只读会话审查实际候选。等价验证复用一次，身份或影响变化时补验受影响部分。
- 过程日志、临时截图和审查补丁存放在仓库外，不提交到 `develop`。
- 按[日常 PR 合入](docs/CI.md#日常-pr-合入)核对身份和评审后正常合并。日常 PR 无需 Actions 状态或 Full CI。合后核对实际树，确认分支无新增工作再[清理短分支](docs/BRANCH_LIFECYCLE.md)。缺必要验证记 BLOCKED，不适用记 N/A。
- 保留候选构建、官方导入、ready、手机和联机验收的真实身份及日志。正式 RC 复用同一有声 GIL，按[平台负载](docs/PLATFORM_LOAD.md)和[发布流程](docs/PUBLISHING.md)取证。千星 MCP 保持 `MILIASTRA_ALLOW_LIVE_WRITE=0`，只写副本。占用用户桌面输入须获本轮授权，正式平台发布由 Owner 人工确认并操作。

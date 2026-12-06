# 项目协作

《杀戮原塔2》是原神千星奇域 UGC。日常从主仓最新 `origin/develop` 建隔离短分支，通过同仓 PR 集成。`master` 只接发布，Release/Hotfix 按[发布操作单](docs/PUBLISHING.md)回流。先核对用户目标、目标分支、在途 PR 与任务，保护他人工作树、唯一证据和已有成果。

- [任务与 Backlog](docs/TASK_EXECUTION.md#开始任务)说明认领、审批和切片。维护任务时先读 `backlog instructions overview`，通过 Backlog CLI 更新已有 Canvas、Builder、WriteScope 和验收证据。
- [SPDD](docs/specs/workflow/spdd-governance.md) 和 [REASONS 与架构约束](docs/ENGINEERING.md#关键架构变更)用于跨模块状态、依赖和生命周期改动。[架构](docs/ARCHITECTURE.md)、[范围](docs/SCOPE.md)、[设计参考](docs/design/UI_REFERENCES.md)和[角色生产](docs/design/characters/PRODUCTION.md)约束相关改动。
- 保持有效断言与[质量门禁](docs/ENGINEERING_QUALITY.md#质量门禁与测试金字塔)（严禁削弱语义或领域断言）。未完成功能沿用[候选 Feature Flag](docs/ENGINEERING.md#候选-feature-flag)，分别验证同一候选的启用和关闭配置，确认正式包清单与打包产物彻底排除未完成功能及专属资源。

- 涉及官方特效、图片、图标与音效选型时，优先通过 `ugc-asset-search` 检索并核对资源类别及 ID。

## 隔离环境验证

| 需要验证 | 现有入口 |
| --- | --- |
| 安装 | Node.js ≥22，运行 `npm ci --ignore-scripts`；官方编辑器与千星 MCP 工具链见[工具链](docs/TOOLCHAIN.md#工具任务索引)。 |
| 文档、指引与接线 | `git diff --check <BASE> HEAD`、`npm run check:guidance`，并运行改动入口相关的定向检查。 |
| 编译、打包与 DAG | `npm run build:data` / `npm run build:ui`（单通道 `scripts/compile.mjs`）、`npm run build:bundle` / `npm run build:bundle:dual`、`npm run check:dag` / `npm run check:dag:dual`。 |
| 回归与 Host 门禁 | `npm run test:build`、`npm run test:domain`、`npm run test:replays`、`npm run test:host`、`npm run test:related`，或全量 `npm test`（约 3.2 分钟）。 |

## 交付给 Owner

- 先用几句话写清结果、待确认事项和直达入口。涉及视觉时，只附判断所需的少量压缩图，确保手机上可直接打开，关键细节清晰。原图、源文件和完整录像按需提供，默认分项交付，ZIP 仅在明确要求时提供。
- 命令、日志、哈希、源文件和完整验收证据留在技术记录，供 Agent 和独立审查复核。构建与验证由 Agent 代办。Owner 看图、阅读结果即可，只有本人必须完成的平台确认单独列出。

## 资产归档

- 构建、测试和机器验收直接读取的文件留在 Git。截图、录屏和宣传原稿在工作区制作，完成敏感信息及权利核查后放到 [STH Drive 根目录](https://drive.google.com/drive/folders/1EinrVCQN85wiu_11ZCsUTc34zTrOgsHU)。项目位置、归属和命令说明见 [资产索引](ASSET_INDEX.md)。
- 归档一份查阅证据时，向 Codex Agent 输入 `Drive 归档 <文件绝对路径> 到 https://drive.google.com/drive/folders/1xjpDgAksEtBQvnGep6lg10qqRnEGSFBp。` Agent 按[归档命令指南](https://drive.usercontent.google.com/download?id=1ODz6mKL_rYGSFgshpCpLrDhr9NU-0wSl&export=download&confirm=t)运行 `archive-drive.js`，验证匿名下载和 SHA-256，失败时保留本地文件。

## 合入与发布

- 在隔离环境按影响验证，记录 PR HEAD、实际 BASE、合并树、命令及结果，由独立只读会话审查实际候选。等价验证复用一次，身份或影响变化时补验受影响部分。
- 过程日志、临时截图和审查补丁存放在仓库外，不提交到 `develop`。
- 按[日常 PR 合入](docs/CI.md#日常-pr-合入)核对身份和评审后正常合并。日常 PR 无需 Actions 状态或 Full CI。合后核对实际树，确认分支无新增工作再[清理短分支](docs/BRANCH_LIFECYCLE.md)。缺必要验证记 BLOCKED，不适用记 N/A。
- 保留候选构建、官方导入、ready、手机和联机验收的真实身份及日志。正式 RC 复用同一有声 GIL，按[平台负载](docs/PLATFORM_LOAD.md)和[发布流程](docs/PUBLISHING.md)取证。千星 MCP 保持 `MILIASTRA_ALLOW_LIVE_WRITE=0`，只写副本。占用用户桌面输入须获本轮授权，正式平台发布由 Owner 人工确认并操作。

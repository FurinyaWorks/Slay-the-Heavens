# 分支生命周期

- 主仓 `master` 保存生产历史，`develop` 是研发主线。从最新主仓 `develop` 切短分支，提交同仓 PR。按 [CI](CI.md) 核对当前 Required Checks 及独立评审，GitHub 合并后自动删除源分支。
- `release/v2.2.0` 和 `hotfix/v2.1.2` 保留到发布和生产历史回流完成，再按 [发布流程](PUBLISHING.md) 删除。以后按需从 `develop` 建 release，从 `master` 建 hotfix。
- 未完成任务留在 Backlog，记录固定提交和接续条件。关闭的 PR 保留原生引用。确有独有成果且缺少可靠引用时，可使用 `archive/<name>` Tag。归档保留成果，任务验收按实际证据记录。
- 两份 Fork 各只保留一个冻结的 `develop`，对齐主仓改革合入后的提交。

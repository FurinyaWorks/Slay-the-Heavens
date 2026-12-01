# 指引维护与机械门禁

[根指引](../AGENTS.md) 是项目入口，Claude 和 Cursor 沿用同一入口。修改指引时运行 `npm run check:guidance` 检查入口预算、链接和命令，再按[工具任务索引](TOOLCHAIN.md#工具任务索引)运行定向测试。

## 工程规范与验证

- 依赖、复杂度、循环依赖及静态诊断见[工程检查](ENGINEERING.md)和[质量棘轮](ENGINEERING_QUALITY.md#增量质量棘轮本分支候选)。
- PR 尺寸和例外格式见[切片检查](../scripts/check-pr-slice.mjs)和[任务执行](TASK_EXECUTION.md#小批量集成)。
- 按变更选择回归见[按影响选测](CI-FAST.md)。独立评审、当前线上保护及合后复核见 [CI](CI.md)。
- 冻结候选的工程验证与官方设备证据分别见[候选身份](ENGINEERING.md#候选身份)和[平台负载](PLATFORM_LOAD.md)。

维护历史见 [TASK-87](backlog-details/AGENT-HARNESS-20261104.md)。

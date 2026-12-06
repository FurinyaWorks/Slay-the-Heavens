# 资产索引

| 去处 | 内容 |
| --- | --- |
| Git 与当前必需的 LFS | 源码、工程规约、构建和测试直接读取的素材、冻结设计、fixture、Golden Replay 与机器验收数据 |
| [GitHub Releases](https://github.com/FurinyaWorks/Slay-the-Heavens/releases) | 带版本号和 SHA-256 的正式 GIL 与构建交付物 |
| [STH Drive](https://drive.google.com/drive/folders/1EinrVCQN85wiu_11ZCsUTc34zTrOgsHU) | 已完成敏感信息及权利核查的查阅资料。项目证据归入 [Evidence](https://drive.google.com/drive/folders/1xjpDgAksEtBQvnGep6lg10qqRnEGSFBp)，宣传图和非生产美术原件按项目目录归档 |

临时截图放在 `screenshots/`，录屏放在 `recordings/`，宣传图的中间文件放在 `marketing-work/`。

Agent 在具备 Google Drive 连接的 Codex 会话按[归档命令指南](https://drive.usercontent.google.com/download?id=1ODz6mKL_rYGSFgshpCpLrDhr9NU-0wSl&export=download&confirm=t)执行脚本，核对匿名下载和 SHA-256。为不可替代资产登记独立副本，并在从 Git 清理前抽样验证恢复。[共享 SOP 目录](https://drive.google.com/drive/folders/1XBeLcHn8emwMC0HB4EANH9y1sZrH97UG)

第三方权利或敏感信息待核实时保留原件，暂停公开。Drive 用于归档和查阅。常规开发、测试、构建与 CI 可独立运行。

## 历史证据

- 2026-11-24 布局离线投影，60 张 PNG。仓库保留几何数据和逐件哈希。[公开图册](https://drive.google.com/file/d/14Qr_1jr_--EJsh20eeGb5UVOt_Z29_K1/view) · [原始场景索引](docs/evidence/release-layout-20261124/screens/README.md)
- 2026-11-09 模拟器诊断，6 份压缩原始报告。仓库保留摘要、校验值和归档成员路径。归档包为 3,978,542 字节，SHA-256 为 `88de4513b313d0bf9c4c71879fb7e11f47578fef39854f2c4fc677428146bf59`。[公开报告归档](https://drive.google.com/file/d/1vxpFqo8pE9ZnGoDJxZOIBRPyLWx5dW_g/view)

两组均已匿名下载并逐件核验。维护者可通过仓库权限从 Git 标签 `archive/pre-lightweight-2026-12-02` 恢复独立副本。

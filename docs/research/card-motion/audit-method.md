# 固定源码审计如何复跑

此工具只读 ZIP 和 GitHub 树 JSON，在内存核验所有 Java 的 Git blob，输出可审计的动作标签候选清单、匹配行号和已知漏网例。不解压、不分发反编译代码，不需要原版游戏、运行时、安装包或额外依赖。

```sh
commit=319009d5df0a82d9fb0f23cc22322286c6a87ec0
curl -fL "https://codeload.github.com/aeubanks/sts/zip/$commit" -o sts.zip
curl -fL "https://api.github.com/repos/aeubanks/sts/git/trees/$commit?recursive=1" -o tree.json
python3 audit-source.py sts.zip tree.json > audit.json
```

工具输入须是固定提交的递归树 JSON，而不是网页、局部树或截断列表。若本地 GitHub API 受限，可从项目已批准的 GitHub 接口导出同一个 API 响应的 JSON 正文；ZIP 与树分开取，再逐个校验文件对象，不从下载 ZIP 反造期望 SHA。

本次实际读回：ZIP SHA-256 `3f42bd7dde08126a9a8a02fc8eed8856c7b8b0dda551f50c62ced838e41ed458`；按路径排序的 Java Git blob 清单 SHA-256 `c6b17cb3e31efeb1c66d509508ae8f4ae0b1faac7d5943345d9d942d2bf43ec9`。固定版本有 **2,008 个 Java 文件，59 个匹配六种候选标签的动作类**。逐文件改一个字节、树报告截断，都会拒绝。UseCardAction 的条件表达式匹配 EXHAUST 和 USE，但仍只计一个类；PlayTopCardAction 是 WAIT，ShowCardAndPoofAction 是 SPECIAL，两例都不在 59 里，输出单列。

这不是 Java 语义分析：动作标签是文本，条件可能由运行时决定；继承、卡牌覆写、匿名回调、共用特效、队列顺序、动态对象及视频证据都需追查。不要把 59 类当作 59 条已经观察到的路径，也不要把历史 57 案例快照当成此次工具的输出或最终覆盖百分比。新发现的可见行为须补到 [覆盖表](coverage.md) 与 [原片时间轴](frames.md)，不得因为不存在于静态清单而漏掉。

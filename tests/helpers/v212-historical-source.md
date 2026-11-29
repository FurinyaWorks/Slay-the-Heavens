# v2.1.2 历史校准来源接续

`v212-historical-source.manifest.json` 只选择已查证的 Git 路径和固定提交；历史全文由 `v212-historical-source.generate.py` 从 Git 对象读取，生成 `v212-historical-source.json.gz`。没有重新生成旧测试、历史实测报告、成本记录或业务断言。

## 重建与核对

从仓库根目录执行，Git 对象库须包含 manifest 中的固定提交：

```sh
python tests/helpers/v212-historical-source.generate.py --check
node --test --test-concurrency=1 tests/ci-complete-calibration.test.mjs tests/ci-posix-shards.test.mjs tests/ci-summary-runners.test.mjs tests/ci-windows-shards.test.mjs
node --test --test-concurrency=1 tests/core-lifecycle-source-inverse.test.mjs tests/game-ui-extraction-source-inverse.test.mjs tests/relic-query-source-inverse.test.mjs tests/actor-presence-source.test.mjs tests/integration-source-epoch.test.mjs
node --test --test-concurrency=1 tests/sts-style-source-epoch.test.mjs tests/watcher-actor-source-inverse.test.mjs tests/watcher-potion-integration-source.test.mjs
```

需要重建来源包时执行：

```sh
python tests/helpers/v212-historical-source.generate.py
python tests/helpers/v212-historical-source.generate.py --check
```

生成器使用 `git ls-tree`、`git rev-parse`、`git cat-file --batch` 获取真实树和 blob。每份文本同时绑定 Git blob SHA-1 和完整内容 SHA-256；gzip 无文件名、固定时间戳。`--check` 比较完整再生成字节和 helper 的固定身份，不改文件。生成过程不导入当前 helper，也不依赖旧生成包存在。

## 证明字段

| 字段 | 来源与用途 |
| --- | --- |
| `beforeCommit` | 默认历史输入 `2ab5404e44c5a57a89d6ffedbacd5bbb1ceb03a3`。 |
| `files[path]` | `before` 是该路径的真实历史 Git 全文；必要的较早输入在 manifest 中另列 `beforeCommit`。`after` 绑定 `afterCommit` 的真实同路径内容，已删除路径显式为 `null`。 |
| `currentRuntime` | `afterCommit` 的所有 `src/lua/*.lua` 和 `config/architecture.json`，每次验证均读取实际完整源码。 |
| `runtimeReceipt` | 未修改的 `sourceEpoch.proof.current`。352 份历史文本均由各自真实 Git 前驱重建；原键序与原可选 `gitBlob` 字段保留后，整份 JSON 必须仍为 SHA-256 `8c8d8f321825ef176854520c2750a3769c76f8f226cf3961f8862d0e3a70c82b`。独立负控再次读取原 `sourceEpoch` 核对同一身份。 |
| `inventory` | `beforeCommit` 与 `afterCommit` 的完整顶层 JS/Lua Git 发现集合，新增文件保留精确源码身份；当前 Full 不删除这些文件。 |
| `wiring` | 本次接线文件：历史端从真实 `dd410cdfba19475b99ae3e2aa89a5d1aa36d2e7c` 读取，当前端绑定工作树完整字节，明确标为 `currentTreeCommitted: false`。隔离 helper 复制入口先精确恢复此接线前的完整字节，再执行原复制 hash 断言。这一字段没有冒充本次新提交的 Git 身份。 |
| `menuCheckpoint` | 固定 `dd410cdfba19475b99ae3e2aa89a5d1aa36d2e7c` 的 895 JS / 1439 Lua、成本、算法、18/16 形状、Quality 源和原菜单新增 Lua。只供明确命名的历史菜单用例使用。 |
| `calibrationCheckpoint` | 固定 `41a99579e41ea685a1d71d9ce6e6e603839968db` 的原校准发现集合。旧库存不由现行文件名猜测或手造。 |
| `historicalCheckpoints` | 逐入口登记真实 Git 检查点；各自只识别明确路径的完整后继。`integration896` 绑定 `fdfe03927a73c7c534f3614c1b1766093b010c60` 的完整 354 项运行时库存，保存必要变化全文；其余路径仍鲜读并核原 Git 身份。 |
| `historicalCheckpoints.integration896.helperInventory` | 原默认文件系统入口的完整静态依赖身份。普通文件绑定 Git blob、SHA-256、字节数；LFS 文件另保留真实 pointer blob / SHA-256，并以 pointer 内的 payload SHA-256 和长度验证已有归档，不重新压缩归档。 |
| `historicalCheckpoints.capacityHotfix` | 固定 e82f Git 前驱的两份构建全文，接续 #1169 实际后继。显式 current 先核原始五份输入及第二次读取；旧构建对只能留在 legacy 域，新旧混合的 current 输入拒绝。 |
| `historicalCheckpoints.refinedHotfix` | 保留原 13 份 raw 来源合同，并为当前 native preview 增加一个实际读取的 companion。当前 14 份原始输入全部匹配真实 Git 后，才进入原历史投影；延迟读取仍比较最初 raw 字节。纯 legacy 不读取或要求新的 preview companion。 |

`files` 的路径选择以完整校准中实际成功读取的来源为依据。初始宽包包含 889 个 Git 前驱，完整原 76 项的读取追踪只使用其中 658 个；删除未使用全文后，再按实际 Hosted 失败入口、运行时与正式门禁合入差异补充必要路径。新加的集成检查点同样只保存不同全文，完整发现与未变文件身份单列，复用已有不可变归档。未裁剪当前运行时的完整验证闭包。manifest 逐路径列出例外提交，生成器仍核每一个 blob，而不是根据报告的成功状态接受来源。

## 接续边界

只识别完整文件身份，接受同一全文的 LF 或统一 CRLF。未知路径、截断内容、混合换行、额外内容和不同版本原样返回，交给原断言拒绝。只有明确记录已删除且磁盘确实返回 `ENOENT` 的路径才能读取其历史内容；路径重新出现时保留实际内容，未知缺失仍抛错。

运行时历史投影要求全部实际运行时源码匹配。一次同步完整投影或单份 receipt 的完整输入循环，可共享一个有界验证批次：入口与成功出口分别全量验证，批次绑定同一个 raw reader 和目标树，`finally` 清理；异 reader、错误目标、异步 callback、Promise 返回值均拒绝。不跨调用保存源码结果或授权。

新增五组负控由 `ci-complete-calibration.test.mjs` 顶层直接导入，正常 Full 会执行。它们覆盖完整来源、LF/CRLF、未知/部分输入、原 receipt 身份、完整发现、新增测试漂移、暖读后的运行时漂移/缺失、批次内漂移、异常重试、异 reader、异步返回及历史菜单检查点身份。

既有 Hotfix capacity cases 同样由完整校准入口执行。两份构建与 refined 当前来源的 Git 后继另验单项旧源、全旧源、冷/暖读取与真实 legacy 路径；第三个原用例仍只验证两个入口到达相同检查边界，不能据其通过宣称所有后续检查完成。完整 raw Full 用例继续独立执行真实现行来源与发现验证。

## 当前公开入口与历史入口

`sourceEpoch` 本身及其 352 份 current、每个 target、原 6/35/50/80/104/116 等 owner 合同均不修改。明确的旧 receipt 用同一年代的输入和 reader 执行原断言；例如旧 116-owner 隔离测试必须物化完整原库存，包含当时尚未退休的 controller。不能用今天的目录发现去代替那份旧库存。

`v212CurrentSourceEpoch` 对当前完整运行时单独准入：实际目录发现、每个 raw owner 的双摘要在投影前后都重新验证，随后才进入原不可变 oracle。默认 reader 与发现绑定同一个明确 source root。未知输入不读 raw owner；旧 reader 不会自动升级为当前 reader；异步投影和 thenable 返回值被拒绝。各公开 facade 只将自己的精确默认 reader 接到此入口，显式历史 reader 保留原规则。直接复用完整 target 文本的入口，另有全文相等断言证明它与原投影结果相同。

公开的 Release selection 读取保留原显式 reader 与实际 live 字节相等的 guard。只有默认实际入口使用绑定绝对根的当前完整闭包；正式历史重放则在一次同步、入口/出口均核实际发现与源码的作用域内读取 canonical 旧 row。退休路径只能从已登记的历史重放作用域恢复，普通当前读取没有通用缺失回退。原重放脚本 hash、5/6/10/13 项数及 60 秒期限不变。

GameUI 退休入口保留两个域：目标逐字等于原 afterSha256 时继续原历史身份与路径/inode/link 合同；目标是当前新源码时，在准备和延迟清理阶段分别鲜验当前完整源根，再验证原 canonical 身份。round3 的当前根分支对当前和 canonical 两种目标都验证全部 raw 源。每个域均先验证全部目标再删除；准备时已存在的目标如果在清理前消失，整批拒绝且其他目标保留，准备时本来不存在的可选目标仍合法。历史目标通过不能称为当前源根通过。

本地增加 Node 堆的命令只能记录为故障定位。它不会改动 CI 的运行参数、时限或阈值，默认命令的 OOM 和实际 Hosted 结果须分别保留；局部 source 测试通过也不等于完整 Full 通过。

## 菜单预测合同的历史范围

`docs/CI.md` 的 2026-11-07 Owner 决定已将 Windows 30 分钟 / POSIX 20 分钟设为性能目标，预测及 60 秒预留用于诊断；物理执行上限是 45/30 分钟。旧菜单用例仍把后续完整 live 发现喂给旧的预测准入，和后加的 raw Full 用例混用了政策时代。

本次仅把该菜单用例明确命名为固定 dd410 历史检查点，保留原 30/20 数字、60 秒预留、所有覆盖和新增 Lua 来源断言。其五个调度、成本及形状输入在使用现有函数前，必须鲜读并匹配完整历史 Git 字节；后续算法变更不能借用旧检查点。返回的来源、库存和所有内层字段冻结。

紧接其后的 `Release bootstrap raw Full` 用例继续读取当前全部 JS/Lua 发现与实际源码，保留 10000ms 未知成本、18/16 分片、完整唯一覆盖和 45/30 分钟物理 guard。新增文件引起的 live 预测超目标照实输出，不以历史检查点冒充当前性能通过。

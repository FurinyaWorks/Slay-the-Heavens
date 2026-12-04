# 工程质量基线与验收

本机制只检测工程质量，不重构玩法。新增数值指标目前为 **report-only**：退出码0表示本轮数据完整、基线可比较且未触发已有规则，不表示大模块、长构造器或全库复杂度已经达标。

## 使用

```powershell
npm ci --ignore-scripts
npm run setup:lua-static
npm run check:quality
```

日常报告只需上述命令。正式工程验收仍用 `npm run check:engineering`：先写质量报告，再运行原架构、静态与既有复杂度硬门禁、四类语义变异和原生UI合同检查。完整Quality、玩法回归与平台验收仍各自负责原范围。

输出 `build/engineering-quality.json` 和 `build/engineering-quality.md`。JSON保留全部模块、函数/初始化块、依赖边、环内调用点、告警及差异；Markdown展示指定模块和前15个热点，不截断JSON数据。CI两个系统的第一片上传报告，失败路径也尝试保留已生成报告；更早的安装失败或作业取消可能根本没有报告，不能视为通过。

入口调用现有 `analyzeSources`、`runStatic` 和固定 `luaparse`；不新增依赖、不自写复杂度算法。全部重新读取源码和执行Luacheck，不消费残留build报告。当前本机一次报告约6秒；这是采集耗时，不是整套CI耗时，双系统/其他机器未作性能承诺。

## 冻结基线

[基线JSON](../config/engineering-quality-baseline.json)固定源码 `1f260a71972b03dae5b63e8d6f12d055973a4c83`，保存源码子树身份、逐模块摘要、完整函数测量、依赖关系、环、73条静态告警和检测输入摘要。冻结前逐模块与该提交Git源码核对，未使用根工作树在途UI或其他未合入重构。它是观察快照，不是新增豁免清单。

原始观察基线与当前规则身份分开保存。[活动规则身份](../config/engineering-quality-policy.json)绑定已合入 develop `48cb48ce` 的 `.luacheckrc` 和固定工具配置，只有这两个完整文件摘要，没有文件豁免或可放宽的参数。主线仅将已有 `Enum` 只读声明从 `abyss_node_ui` 移到 `abyss_node_ui_input`；测试将这一次所有者名称替换逆转后，完整文件摘要必须仍等于原基线，证明没有增加全局许可、忽略项或排除文件。工具版本、计算方法和原始基线数值均未改动。未来规则变动仍须明确审查并更新活动身份，不能覆盖旧观察数据；报告同时保留原规则摘要、当前摘要和 `ruleChanges`。

| 指定模块 | 文件行数 | 最长函数跨度 | 最高圈复杂度 |
| --- | ---: | ---: | ---: |
| abyss_combat | 2071 | 145 | 86 |
| abyss_battle_ui | 1828 | 1781 | 15 |
| abyss_node_ui | 1491 | 1386 | 117 |
| abyss_run | 1312 | 104 | 57 |
| abyss_nodes | 1109 | 138 | 101 |
| abyss_game_ui | 890 | 867 | 65 |
| abyss_feedback | 715 | 595 | 44 |

- 全库220模块、3369函数及220初始化块，3589/3589项测量完整。
- 275项复杂度超过15；此数包含初始化块，是热点统计，不是本轮新增上限。全库最高为 `abyss_card_actions.M.apply = 118`。
- 长构造器：battle_ui.M.new 1781行、node_ui.M.new 1386行、game_ui.M.new 867行、feedback.M.new 595行。跨度包括内部函数，即使各个回调复杂度低，构造器仍按完整范围报告。
- 完整依赖图有1个76模块的强连通分量、496个内部调用点；其中包含既有延迟导入。全图共有1259调用点，其中80个标记为既有已审查延迟调用。强连通分量不是一条简单环，也不是运行时一定失败的证明。
- 原架构门禁通过；Luacheck1.2.0静态告警73条，新增0；既有battle/UI和指定职责复杂度硬门禁通过。这些局部通过不能代替全库治理。

重放到48cb48ce后的本地全量报告为231模块、3479函数、3710/3710测量，当前静态告警60条；对原观察基线按精确坐标报告31条新增、44条移除，不将行位迁移自动当作消除。Node UI入口为245行、最长函数221行、最高复杂度14；其提取模块仍全部受检。上述数值是后续主线整合结果，不覆盖表中的原始基线，也不扩大为全库达标。

## 固定测量口径

- 递归发现 `src/lua/**/*.lua`，无排除文件。空扫描、链接条目、无法解析的源码、重复模块身份失败；新辅助文件自动进入测量和架构分类检查。
- 文件行数包括空行、注释，终止换行不额外算一行。源码摘要将CRLF规范为LF，Windows/Linux可比较；源文件不被改写。报告中摘要是规范化源码摘要，不冒称原始磁盘byte hash。
- AST记录所有具名、匿名、嵌套函数和初始化块，函数行数为完整起止行（含内部函数）。`new/create`只是构造器名称标签；所有函数都报告跨度，改名无法消除长函数。AST范围与Luacheck各自测量不同属性，不相加伪造一个新复杂度数字。
- 复杂度完全来自固定Luacheck。每个AST函数关键字及初始化块必须恰好对应一个W561测量；main与首位function同坐标仍是两个不同对象。中文、emoji、组合字符按Unicode列转换为AST的UTF8字节位置。缺测、重复、错位、未知文件/格式都失败。
- 函数对应关系用词法父级、名称和同名出现次序；行移动不会自动变成新增函数，改名/搬到其他模块则明确报告删除与新增。此身份不是语义等价证明，不能凭它断言重构行为不变。
- 依赖边复用现有作用域AST结果，全图SCC包含已审查延迟导入。全库唯一依赖对的增减另报；调用点及延迟标记保留于环数据。原架构的即时加载循环硬门禁保持原样，不用延迟白名单把完整图说成无环。
- 静态告警按文件/行/列/代码/信息的多重集合比较，新增和移除分列。行位迁移按一增一减，不自动猜测或豁免；原 `config/luacheck-baseline.json` 的精确告警门禁继续执行，不自动更新或增加条目。
- 检测口径/工具版本不匹配拒绝比较；`.luacheckrc`和固定工具配置偏离当前已审查活动身份时失败，缺失身份、缺少摘要或加入例外选项也失败。旧观察基线的输入摘要不随重构改写。检测脚本、架构分类、静态基线及规则所有者迁移的变化列在 `ruleChanges`，必须审查实际diff，摘要变化本身不证明规则变松或变严。

## 新硬门槛何时启用

本轮不把现有2071行等债务数值设置成“允许上限”，也不提前加全库15上限制造失败。新文件行数、完整函数/构造器跨度、全库函数复杂度及完整依赖环的**数值硬门槛尚未启用**；当前新增失败仅保护测量完整性与可比性，已有门槛不变。

整合后的主线已在独立 Node UI 重构中启用该职责全部模块≤1000行、全部函数≤350行及复杂度≤15的专项门禁；本切片保留它，见[工程入口](ENGINEERING.md)。这里的“尚未启用”指本工具新增的全库数值门槛，不撤回已完成重构的专项验收，也不把旧观察基线刷新成新值。

对应重构完成后，在同一个重构PR或明确承接的规则PR中：

1. 保留本冻结基线，提交重构后的完整报告；以最终绝对值验收，不以降幅代替达标。
2. 审查受影响的完整职责及全部提取helper，结合模块增减、函数增减、依赖边和告警变化判断有没有转移热点。无意义切碎模块即使数值下降也不能通过职责验收。
3. 取得行为回归、构建模块完整性与当前SHA验证证据后，按已验收职责明确绝对限值并接入现有硬门禁；匿名、嵌套函数和初始化块仍完整测量。给旧高值和超限helper各补真实失败对照。
4. 启用规则需审查diff，不改文件排除、增加白名单、缩小受检职责或改测量口径凑数。没有证据的职责保持待治理，不写“整体完成”。

CLI只有可选基线文件路径供独立比对，无自动刷新基线、忽略文件或放宽阈值参数。不得覆盖冻结基线消除差异；确需另立历史切点时，保留旧快照、明确原因并单独审查。

工具能发现数值与结构变化，不能机器证明拆分有业务意义、规则等价或平台体验合格；这些仍由职责审查与相应回归证明。

## 增量质量棘轮

新代码相对**当前被测 Git 基线 SHA**执行额外准入，不重写既有冻结观察快照，也不让已有高 CC/大 SCC 阻塞无关 PR。

- 新 Lua 函数（含匿名、嵌套和初始化块）：CC ≤15；已有函数原本 CC>15 时不可进一步增长。新 Lua 模块 ≤1000 物理行；已超限旧模块不可继续增长。既有更严专项门禁保持。
- 依赖图仍复用原 AST/SCC 算法并包含延迟 require：不得产生新 SCC、扩大旧 SCC，或增加旧 SCC 内部唯一依赖对总数。拆环和减少耦合可通过；数值不能证明职责拆分有意义。
- 只对 Git diff 中改动的 Lua 文件重新测量两侧 CC；全量依赖图复用现有扫描器。代码未涉及 Lua 时直接跳过 Luacheck，减少不必要的 CI 开销。两侧完整源码从精确 Git 提交树和 blob 批量读取；架构与 Luacheck 配置从候选 HEAD 读取，不以工作树、暂存区或未跟踪文件替代，不读取历史 build 报告。
- 手动 Quick feedback 在 Linux 选测前运行棘轮。发布 PR 的 Quality Fast 在 Linux 运行；Quality Full 在 Windows 首个 rules 分片运行，比较基线取发布 PR 目标 SHA、显式指定的手动 Full 基线或 master push 的前一 SHA。缺比较基线的手动 Full 不执行增量比较。产物为 `build/quality-ratchet.json`。
- 日常 develop PR 涉及 Lua 时，在已提交的实际候选运行 `node scripts/check-quality-ratchet.mjs --base <40位目标提交SHA>`，先运行 `npm run setup:lua-static`。架构配置改动另运行 `npm run check:architecture` 验证规则与依赖。保持冻结基线、测量器和扫描范围。
- 函数身份复用同一 AST 的可选结构上下文与内容指纹：同文件、已匹配父函数下先匹配未变内容，每份旧额度只使用一次；只允许双方原本唯一的上下文继承编辑后的额度。注册目标/事件参数、表与分支归属及参数位置不同不能共用旧债；歧义不按序号兜底。跨文件移动、改名及改变归属视为新函数，须≤15。已提交生成Lua采用同一规则，未提交build输出不参与。默认既有量测字段不变。
- 这个增量规则只阻止新债，不冒称全部旧债已清零；仍须独立评审确认业务职责与行为等价。

日常 PR 按[现行合入规约](CI.md#日常-pr-合入)记录实际 BASE、HEAD、候选树、影响范围验证、独立复审及合后核验。发布验收遵循[候选提测流程](CI-FAST.md#候选提测与打回重测)。

精确提交输入修复见 [前轮记录](backlog-details/M7-QUALITY-RATCHET-HEAD-20261111.md)；随后匿名身份及历史库存修复见 [本轮收口](backlog-details/M7-QUALITY-RATCHET-CLOSEOUT-20261111.md)。

## Lua 实际行覆盖与 CRAP

在已提交的工作树中使用现有 Lua 测试入口。先准备对应源码的构建输入和固定工具。

```sh
npm ci --ignore-scripts
npm run setup:lua-static
npm run build:data
npm run build:ui
node scripts/map-ui-layout.mjs
node scripts/check-lua-coverage.mjs --suite /path/to/raw-lua-fixtures.txt
```

测试清单每行写一个当前原生 Lua fixture 路径。不传清单时执行全部原生 Lua fixture。采集复用现有 Lua 测试 worker 及其超时约束。输出 `build/lua-coverage.json`，包含准确源码提交、测试树、实际 fixture 和生成 Lua 摘要、工具身份、每个 fixture 的测试耗时、风险分布和热点。报告仅覆盖所列测试范围，包括由这些 fixture 启动的 Fengari 进程。Fast 和原有复杂度硬门槛保持原路径。

LuaCov 0.17.0 在固定 Fengari 上调用不可用的 `io.open`。采集器订阅 Fengari 行事件，按 Lua 原型分别合并命中。可执行行来自同版本 VM 编译的行表，排除无源码语句的隐式末尾返回和附加指令。函数汇总只使用自身原型，AST 位置歧义、无法确认的来源以及缺测均保留 `unknown`。冻结回放从外部快照加载的 Lua 不计入现行源码命中。全程测量成功时，未加载的可测文件作为 `unloaded` 记录 0%。CRAP > 30 当前用于定位风险。

比较 BASE 与 HEAD 时在各自工作树使用同一版本采集器和测试清单。保留 BASE JSON，再在 HEAD 增加 `--against /path/to/base-report.json`。两次采集均完整，且测试路径与摘要、测试和运行树、工具与规则、锁文件及生成 Lua 均一致时，报告逐函数和跨阈值变化。分片报告还须使用同一分片划分、生产端和地图布局。

输入有变化时，报告保留两次统计和具体改动，趋势标记为 `unknown`。BASE 文件缺失、无法解析或内容不完整时，仅趋势标为 `unknown`，当前测量仍独立保留。现有 Luacheck、CC 和 SCC 检查照常执行。

### Full 分片采集与汇总

现有 Windows Full 的 Lua 回归步骤可在 `map-ui-layout.mjs` 之后用以下命令执行原测试分片并采集。填写现有矩阵序号及总数，保留现有 `workers=2`。同一运行的分片使用相同 variant，至少绑定原生运行 ID、重试次数及执行池。

```powershell
$variant = "github:${env:GITHUB_RUN_ID}:${env:GITHUB_RUN_ATTEMPT}:windows-2025"
node scripts/check-lua-coverage.mjs --capture-shard "1/8" --workers 2 --variant $variant
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

在 workflow 中用 `matrix.shard` 和 `strategy.job-total` 替换示例 `1/8`。捕获保持原测试退出码并保留断言输出。用现有 Artifact action 保存 `build/lua-coverage-shards/shard-<序号>-of-<总数>.json`，artifact 名含运行 ID、重试次数及序号。下载各工件到独立子目录，保留重复分片供汇总识别。

在同一提交的聚合作业中安装同版 Node 与锁定的依赖，准备聚合机的固定 Luacheck。合并只运行一次静态测量并读取已执行的 Lua 分片，不重跑回归或构建 Lua。Windows 生产端和 Linux 聚合端的文本哈希统一 LF，实际生产端的生成 Lua 和布局按原字节摘要跨分片复核。

```sh
shards="$(node -p 'JSON.parse(process.env.WINDOWS_SHARDS).length')"
variant="github:$GITHUB_RUN_ID:$GITHUB_RUN_ATTEMPT:windows-2025"
node scripts/check-lua-coverage.mjs --merge-shards "$RUNNER_TEMP/lua-coverage" --shards "$shards" --workers 2 --variant "$variant"
```

`WINDOWS_SHARDS` 取现有 impact 输出的 Windows 分片 JSON。合并重新计算原分片清单与输入身份，完整输出仍为 `build/lua-coverage.json`。缺片、重复、用例失败、采集失败或混入其他产物时保持 `unknown`。本地探针可在捕获和汇总使用同一 `--suite` 清单。串行采集使用现有单 worker，每个 fixture 保留独立包装进程。接入前继续使用原有工作流和 Fast 路径。

可复用第一片已有的 `engineering-quality-windows-<run>-<attempt>` 工件，省去聚合机再次运行 Luacheck。由调用方从已核实的同一运行、同一 attempt 的成功 Windows 第一片工件取得 `engineering-quality.json`，并传入已核实的文件 SHA-256。摘要用于绑定文件字节，工件来源由既有交付流程核实。

```sh
node scripts/check-lua-coverage.mjs --merge-shards "$RUNNER_TEMP/lua-coverage" --shards "$shards" --workers 2 --variant "$variant" \
  --engineering-report "$verified_engineering_report" --engineering-report-sha256 "$verified_report_sha256"
```

聚合继续核对现行源码、检测输入、生产端 Luacheck/解析器身份及每个函数的 AST 归属。原生失败仅源于按现行基线精确重建的普通 Luacheck 告警时可复用完整测量，报告保留原失败状态与错误数，原生退出码保持原值。显式提供的工程报告与复核输入不符时，结果保持 `unknown`。省略两项参数时沿用聚合机静态测量。

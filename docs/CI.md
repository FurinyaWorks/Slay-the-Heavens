# 工程验证与集成

## 日常验证

从最新主仓 `develop` 切隔离短分支，在 Codex Cloud、Dot VM 等环境按[影响范围](CI-FAST.md)完成必要验证。文档与治理配置按需做静态、工作流接线或相关合同测试。产品改动验证实际构建、关联回归和必要的离线模拟。跨模块、高风险和正式发布按实际风险扩大范围。Quick feedback、Quality、Licenses 和性能诊断保留手动入口，已有等价证据可直接引用。

## 核心分支原生保护

以[有效 Rulesets](https://github.com/FurinyaWorks/Slay-the-Heavens/rules/25870651)为准。`develop` 保留 PR 集成、解决评审线程、禁止强推和删除。常规 PR 的必需批准数为 0，GitHub 对无法归属的变更仍可要求额外批准。日常不要求 GitHub Actions 状态、签名或 Merge Queue。发布分支沿用各自生效的保护和正式验收。

## 日常 PR 合入

1. 从 GitHub 读取 PR HEAD 和目标分支当前 BASE，在隔离工作树检出实际候选，确认合并树和改动范围。已有证据须覆盖同一源码、相关输入、平台与风险。
2. 在 PR 或原任务记录完整 HEAD、BASE、候选树、执行命令、结果和未验项。独立会话审查实际组合及证据，记录发现与处理结果。组合内有实质变化时，补充受影响的验证及复审。
3. 合并前再读取 HEAD 和 BASE，确认身份、依赖和评审线程。日常使用 GitHub 正常 Squash Merge，例如 `gh pr merge <PR> --squash --match-head-commit <HEAD>`。合后读取实际提交、父提交与源码树，确认受验内容已进入目标分支。核对源分支仍是已合 HEAD，再清理短分支。
4. 缺必要验证标记 BLOCKED，不适用标记 N/A。发布分支、生产历史回流和官方/实机的取证按各自流程完成。

## 手动版本提案与 Release 元数据

现有 [Release proposal](../.github/workflows/release-proposal.yml) 的 `propose` 仍只生成提案 PR，并跳过 GitHub Release。手动 `prepare` / `verify` 使用只读权限，从已有工程 Tag、候选构建回执给出的 SHA 和 Release 附件生成或校验元数据。结果见 Actions Summary。草稿可由有权访问草稿的维护者用相同脚本校验。入口与平台确认步骤见[发布操作单](PUBLISHING.md#双版本号与发布记录)。

Release Plan 沿用现有[版本规划](versions/GOVERNANCE.md#release-准入)。冻结时人工对账必交付任务、依赖和已合 PR、批准设计版本、验收证据、发布范围及冻结源码 SHA。缺项保持待补，按既有发布门禁复核。

**Build Once Promote Everywhere** 指同一 RC 在提测、官方发布和 GitHub 归档中复用同一份正式有声 GIL。按[候选提测流程](CI-FAST.md#候选提测与打回重测)核对冻结源码、配置、构建收据、工件 ID 与实际 GIL SHA-256。源码、发布配置、构建身份或工件改变时开新 RC 并重验。晋级仍走现有 Full、Licenses、正式性能、官方与设备验收及 Owner 人工发布流程。

## 生产历史回流与祖先门禁

Release 或 Hotfix 合入 `master` 后，从最新 `develop` 创建短分支，以实际生产 SHA 合并，回流 PR 使用保留父提交的 Merge Commit。固定生产 SHA、PR HEAD、开发 BASE、合并树、冲突处理、独立评审和发布回流验证，合并前确认候选包含生产历史。

合后执行 `git merge-base --is-ancestor origin/master origin/develop` 并比较实际合并树。[发布结项](PUBLISHING.md#release-与-hotfix-回流结项)说明正式 Full、Licenses 和 Release backflow 的精确证据入口。

## 已审阅 PNG 的按需 LFS 读取

`ci-reviewed-lfs.mjs` 只允许 `art/cards/traveler-geo/` 中已审阅的六个精确 PNG 路径、OID 与字节数，冻结对象 payload 合计上限为 **5,983,528 字节**。本次Cleave及身份修正版Heavy共新增4对象、4,202,803字节；Armaments既有2对象保留，旧Heavy两对象仅在历史保留、不重复上传。拉取前校验 index 指针，缓存命中也不能绕过；拉取后必须验证真实 PNG 签名、完整 SHA-256 和字节数，原资产与 license 验证继续执行。指针文本不能充当已验证图片。

Quality 的图片准备与执行共用 `ci-shards.mjs` 计划；独立 LFS 工具仍保留原生 Node 分片诊断接口。只在实际承载 `reviewed-traveler-geo-assets.test.mjs` 的一个 Windows 分片及一个 POSIX 分片准备六图；Licenses 全 inventory 审计另准备一次。新增测试文件会移动分片，选择器不固定分片编号；原生 Node CLI 前后插入探针验证一致。presentation 没有这些图片依赖，不额外拉取。

checkout 默认 skip-smudge。仅显式 `git lfs pull --include=<六精确路径> --exclude=`，不使用 `fetch --all`、目录通配或历史全量拉取；git-lfs 3.6.1 的 pull 只扫描当前引用/index，不读取 fetchRecentAlways 的历史抓取设置。测试同时覆盖被扩大的 recent 配置和缺失的非目标对象。

使用既有 `github.token` 的只读权限，认证只放 Git 子进程环境，清除原 token 环境项且不回显 Git stderr/headers；不持久保存凭据，不增加工作流写权限。干净runner所需LFS filter仅用本次Git命令的`-c`设置，不修改持久Git配置。沿用本地 `.git/lfs/objects` 缓存及 npm/pip 现有缓存，不新增大型远程 cache。对象已在本地则不重新下载；缺失对象、超预算、OID 变化、错误内容均失败，不静默跳过。

上述上限是**允许对象的逻辑 payload**，不是 HTTP/TCP 字节、账号月度用量或费用硬限额。协议开销及额外运行不包含在内；传输关闭额外重试且有界超时。本地涉及媒体的验证须实际还原指针内容。正式发布沿用当前 SHA 的完整托管 Quality/Licenses 验收。

完整执行提速记录、权重来源与实际时长对照见 [TASK-75](backlog-details/TASK-75.md)。权重只改变文件归属，不决定文件是否运行；未测新文件使用正数保守权重，日志输出 `CI_FILE_TIMING` 包含真实文件耗时，后续校准无需选测器。

托管 Windows 的原始 Lua 阶段使用 `--workers 2`，最多同时运行两个独立夹具进程。每个进程仍调用原同步 `runLua`，保留原超时和输出上限，失败后继续其余文件并使汇总失败。输出按完整夹具缓冲后写入，便于核对无重漏。本地默认使用 1 个 Lua worker。Lua 分片仍以 JS 分配负载作为初始权重，保留正式验证的原有 Runner 矩阵和检查。

GitHub 托管 Full 的 JS 分片可将文件划为两组，在隔离的检出内分别逐文件串行，最后合并计时记录。本地执行沿用单组。原分片清单中的每个文件执行一次，沿用作业时限和测试失败语义。

原始Lua的双进程只用于历史实测不足10秒的短夹具；达到10秒或未测的新夹具独占执行，再启动短夹具池。分片将独占夹具按占用两个潜在槽位计费。

2026-11-07 Owner要求停止逐秒放宽、反复整套重跑：Windows30分钟、POSIX20分钟改为性能目标，当前执行硬超时分别45/30分钟；耗时预测及60秒预留只作提示，不因超过预测扩分片或阻止交付。17/13分片、worker、安全资格、完整唯一覆盖、功能断言与正式发布所需检查继续执行。默认Lua防卡死预算集中于`ci-timeout-policy.mjs`；调用方显式timeout和故意超时测试仍按原值执行。Sapphire每片准备、构建、Lua共用90秒防卡死预算，原21组与五片不变。保留真实耗时日志，用实际性能回退证据处理速度问题。

同一SHA的Full因临时runner故障失败时，保存日志、定位原因后可用GitHub原生`gh run rerun <run-id> --failed`只重跑失败作业；已有证据验证器按同run、同SHA、每个作业最新执行验证，保留前次成功作业。当前比较基线与实际受验组合也必须相同，基线推进后旧组合不能借用。业务失败必须修复，新SHA仍重新执行完整验证；不自动循环重试，不将旧失败记为成功。Fast 仍要求当前 attempt 完整双平台。

两项required汇总使用`!cancelled()`：普通失败或跳过依赖仍进入原严格shell断言，整轮被取消则不再排队执行汇总，避免旧run占着同PR并发组阻塞新候选。取消没有成功资格。已卡住的历史运行在核对精确过期HEAD并保留证据后，可用GitHub原生force-cancel清理，不反复取消或重跑业务。


## 既有媒体的精确 LFS 存储与完整比较

2026-11-12 合流冷检出为218235384字节，原128MiB门禁据实拒绝。既有738条PNG/JPEG/GIF路径改为LFS，705个不同对象合计117369505字节；这是既有原字节的存储迁移，不是新增素材、授权或运行时容量。`config/ci-media-lfs.json` 固定每路径原SHA、大小、原许可类别及source9ed/base3a的真实旧binary Git OID。原六PNG的5983528字节上限、四预览组、原资产校验与所有许可正文不变。新清单只允许当前精确对象，不抓历史、不用目录通配；对象总量按OID去重，不冒称HTTP/TCP或费用上限。

PR646 的 f347 冷检出实测159956847字节，仍由原128MiB门禁拒绝；8MiB比较源准备已通过。清单的独立 `evidenceExtension` 仅迁移该提交新增的58个native state gzip对象，共37495268原字节、76条精确文档路径（含18条inspection别名）；每条冻结原SHA256、大小、Git blob OID、既有来源类别与f347来源。原738条记录和117369505字节预算原封保留；扩展单列预算，复用同一恢复、索引、逐字节认证及90秒期限。`tests/helpers` 来源归档和任意未登记gzip不在迁移范围。许可检查也将清单精确登记的gzip纳入敏感路径，恢复后验证原始字节，不以文件扩展名跳过。

Windows hosted仍从空Git数据库检出精确SHA、depth2及双父，增加blob:none。pack guard前取全实际parent/比较base中缺失的非清单blob，保留fetch pack并禁止自动维护；新增missing对象实际原字节总量超过8MiB即失败。原128MiB原样计算全部检出及预取pack；之后禁止lazy fetch。数据量断言是下载后验，不冒充传输前限流。安装式runner的原增量128MiB检查和有界long-push后备保留。

二进制转换不能靠漏读旧对象来跳过有效空白检查。`ci-whitespace.mjs` 鲜查全部before/after/index路径的cached及working属性，排除集合只能恰为清单；每路径必须是精确普通100644指针，旧侧只能是该路径已实读确认前8000字节含NUL的冻结旧OID或当前pointer，且旧diff属性不得强制text。指针采用完整字节验证，其余所有文本仍执行原git diff --check及rename语义。未知旧OID、额外排除属性、symlink mode或指针漂移均拒绝。冷partial clone负控证明旧binary保持missing，文本空白仍失败，比较后没有新增未计量pack。

Full、Fast、Quick、Licenses及presentation在实际读取媒体前恢复并逐文件验证原始SHA和大小；无token的缓存命中同样重验索引/模式/内容。只读token仅放Git子进程，不持久化或回显认证信息；关闭额外重试，准备共用90秒期限及原步骤时限。metadata导入不依赖可选globSync，实际分片仍在固定Node24.18.0运行，presentation显式同版。新实现不新增job、worker或放宽测试/官方容量门槛。

发布 PR 检查使用主仓 PR 的实际合成提交。Full 的 impact 按冻结清单下载并校验媒体一次，当前运行内的 Windows/POSIX 分片取同一份中间工件并重核索引、大小和 SHA-256。既有受审 PNG、运行预览和许可证验证继续按各自入口执行。工件保留七天，超过保留期的失败分片需从 impact 开始重跑。

治理以原生机制为底座。新增自定义防护先用真实失败证明需要，再比较故障拦截、CI耗时和维护返工；先做最小诊断，按已发生的问题逐步补强，不预先堆叠来源快照、签名或强制收据。持续复用 `ci-run-costs.mjs` 按需取样，不新增常驻统计任务。

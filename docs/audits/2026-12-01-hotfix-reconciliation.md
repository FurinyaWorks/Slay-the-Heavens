# Hotfix 强制对账与 GIL 打包瘦身基线（2026-12-01）

- **对账基线**：
  - `origin/develop`：`25d76f86da6941069d0ccbf7f82d876e89d6b4b9`
  - `origin/hotfix/v2.1.2`：`39b1a9a2e`（相对 `develop` 92 个独有提交：40 业务/工具 + 52 历史测试夹具对齐）
  - `origin/release/v2.2.0`：`0cb4cbe77`（相对 `develop` 43 个独有提交）
  - `origin/master`：`b8579d2dd`（相对 `develop` 0 个独有提交，已完整合入）
  - 参考收敛检查点：`a6fa48ee1d802ba8f06bae21280725a357e34b50`

---

## 1. 核心结论

1. **`origin/release/v2.2.0` 已 100% 对账回流至 `origin/develop`**（通过 PR `#1181` `7f278195e` + `#1182` `341fb0fbf`；唯一余项 `#1266` SPDD 文档已被 `#1263`–`#1271` 覆盖）。
2. **`origin/hotfix/v2.1.2` 中全部 HF-01～04 及 AUD-01～16 运行时修复均已回流至 `origin/develop`**（PR `#1185`–`#1230`）。
3. **唯一成组缺失（`FIXED_NOT_BACKFLOWED`）**：`hotfix/v2.1.2` 上的 6 个连续 PR 集群 —— **PR `#1169`**（三档画质与懒加载页面材质：11 个新 Lua 模块 + 3 个构建脚本）、**`#1172`**、**`#1173`**（QualityRoots 挂钩）、**`#1174`**、**`#1175`**、**`#1178`**（居中设置页）。注意 `#1178` 在 hotfix 分支存在两处静态/复杂度未收口缺陷（`abyss_game_ui_navigation_view.lua:122` 未声明 `minimal`；`abyss_game_ui_input.lua` 复杂度超标）及 1 项延期体验（局内画质即时切换），移植至 `develop` 时须一并根治。
4. **双分支均未修复（`UNFIXED`）的高优真实缺陷**：
   - **Tactical Badge 确认软锁**（`src/lua/abyss_combat.lua:1177-1208` 缺失 `rareTacticalBadge` + `uid == 0` 分派）；
   - **PC A 档活跃控件超 5,200 预算**（即便合入 `#1169` 仍达 5,349–5,992；已定位 295 个非活跃孤岛控件可裁减）；
   - **`native-cache-core` 异常回滚缺口**（`SetActive` 抛错或同主兄弟可见性漂移）；
   - **`abyss_map_ui.lua:726` `scrollBy` 重入浪费**（关闭路线后仍执行 272 节点 + 141 边 `SetActive`）；
   - **离线 P95 退化未收口**（卡组 130→204ms，奖励→地图 50→130ms）；
   - **敌人选中框与攻击热区统一**（已有完整修复存档于 `FurinyaDev/Slay-the-Heavens-Fork-A` 标签 `archive/fork-a/fix/enemy-target-geometry` @ `b685bbee`，未合入 `develop`）。

---

## 2. 逐项对账矩阵

| 条目 / PR | 来源 | 分类 | `origin/develop` 实证与处置 |
| --- | --- | --- | --- |
| **HF-01～04** | `#1091`–`#1094` | `BACKFLOWED` | 已合入 `#1191`、`#1194`–`#1196`、`#1215`、`#1230` |
| **AUD-01～10** | `#1096`–`#1110`, `#1166` | `BACKFLOWED` | 已合入 `#1193`、`#1194`、`#1197`、`#1199`、`#1201`、`#1202`、`#1208`、`#1209` |
| **AUD-11** | `#1106` | `BACKFLOWED` / `PENDING_VERIFICATION` | 代码已合入 `#1203`；实体手机真触控验收待阶段候选复测 |
| **AUD-12～16** | `#1111`, `#1112`, `#1115`, `#1116`, `#1154`, `#1156`, `#1158`, `#1161` | `BACKFLOWED` | 已合入 `#1186`、`#1188`、`#1198`、`#1205`、`#1210`–`#1214`、`#1216`、`#1221`、`#1222`、`#1224`、`#1226` |
| **v2.1 性能门禁 / 音频 / 遗物分页** | `#1113`, `#1127`, `#1132`, `#1168` | `BACKFLOWED` | 已合入 `#1185`、`#1187`、`#1189`、`#1190` |
| **PR `#1169`（三档画质与懒加载材质）** | `b44daff93` | `FIXED_NOT_BACKFLOWED` + `PARTIAL` | 仅摘取 `#1190`/`#1229` 两个子修补；11 个 Lua 模块与 3 个构建脚本缺失；PC A 仍超 5,200 控件 |
| **PR `#1172` / `#1174` / `#1175`** | `d64de93b9`, `26d40216b`, `cf1fccf23` | `FIXED_NOT_BACKFLOWED` | 随 `#1169` 一起移植至 `develop` |
| **PR `#1173`（卡牌说明重入 + QualityRoots）** | `d5fa85da5` | `PARTIAL` | 基础重入修复已合入 `#1206`；QualityRoots 挂钩随 `#1169` 补回 |
| **PR `#1178`（居中设置页与画质按钮）** | `2bdee91da` | `FIXED_NOT_BACKFLOWED` + `UNFIXED` | 移植时一并修复 `minimal` 未声明、输入复杂度超标，并实现局内画质即时切换 |
| **Tactical Badge 确认** | `a6fa48ee` | `UNFIXED` | 阶段 1 首切片直接修复 `src/lua/abyss_combat.lua:M.chooseCard` |
| **native-cache-core / Map scrollBy / PC A >5200 / P95** | `a6fa48ee` | `UNFIXED` | 阶段 1 切片 1D 根治 |
| **敌人选中框与攻击热区统一** | Fork A `b685bbee` | `FIXED_NOT_BACKFLOWED` | 阶段 2（或阶段 1 末）分配新 Backlog ID 变基合入，避免与历史 `TASK-116` 三撞 |
| **TASK-4.21 / TASK-105** | Backlog | `PENDING_VERIFICATION` | 阶段 1 瘦身与三档画质落地后，在同一冻结候选补齐官方编辑器 20MB/3MB 与真机实测 |
| **release/v2.2.0 全部 42 工程提交** | `702596bcd`..`1f1349ca0` | `BACKFLOWED` | `#1181` + `#1182` 全量回流 |
| **hotfix v2.1.2 版本元数据与 52 个历史测试对齐** | `37f718130` 等 | `SUPERSEDED` | `develop` 已由 `#1185`–`#1271` 演进取代 |

---

## 3. GIL 打包冗余基线（`origin/develop@25d76f86d`）

在隔离临时目录运行正式配置构建（`--official-assets --refined-release-monsters --native-page-lifecycle` + `competition-lua-v3`）实测：

- **静态 UI 控件树**：`game-ui.json` = **18.34 MB（25,273 静态控件）**，`game-ui-templates.json` = 715.3 KB（16 模板）。其中 `nodePanel` 10,000、`battlePanel` 6,260、`menuPanel` 2,308、`mapPanel` 2,037、`characterPanel` 769。移植 `#1169` 懒加载模板是最大减负杠杆（移动端 B 档活跃控件降幅 ~55%）。
- **打包 Lua（390 模块）**：总计 **4,254.1 KB**（372 个 `src/lua` = 2,800.2 KB + 18 个生成模块 = 1,453.9 KB；注：`abyss_original_v4_data.lua` 564.4 KB 已被 `competition-lua-v3` 桩化为 0.1 KB）。
- **面向三幕双精品职业（岩旅行者 + 伊涅芙）的可裁剪冗余**：
  - **严格延期职业与第四幕源码**（按需桩化，保留仓库完整开发源码与测试）：
    - Watcher（10 文件，**78.4 KB** packed）
    - Silent（8 文件，**60.8 KB** packed）
    - Original V4 运行时 Lua（4 文件，**52.0 KB** packed — 配套数据已桩化，运行时文件成死代码）
    - Act 4（3 文件，**16.3 KB** packed）
  - **已禁用特性 / 死代码**：`abyss_component_bridge.lua`、`abyss_component_pages.lua`、`abyss_v25_texture_runtime.lua`、`abyss_v25_card_surface.lua`、`abyss_lumine_idle.lua`（**~54.0 KB** packed）
  - **重复与废弃美术数据**：
    - `lowCostArt.enemy`（**91.1 KB** raw / ~44 KB packed）及 `build-native-candidate.mjs:230` 在 `--refined-release-monsters` 启用时仍向怪物模板挂载旧低成本控件
    - `abyss_traveler_portrait_assets.battlePixel`（**5.0 KB** dead）
    - `abyss_data.classRelicSources` 中未开放的 Silent / Watcher 条目（保留 Defect 条目以供伊涅芙使用）
  - **注意保留**：Act 3（60.2 KB）与 Defect（67.6 KB）属于 2026-12-01 授权的正式扩张范围，阶段 1 瘦身时按构建档位可控配置，绝不误删开发源码或双职业共用机制。

*(注：GIL 文件字节缩减不等同于千星官方编辑器实际关卡/服务器容量读数；阶段 1 瘦身落地后须分别记录 GIL 体积、官方编辑器读数、运行时控件与设备性能。)*

---
id: TASK-123
title: 打通 Soul II 三幕全流程并交付可玩候选
status: In Progress
assignee:
  - codex
created_date: '2026-12-06 03:57'
updated_date: '2026-12-06 04:25'
labels: []
dependencies: []
references:
  - TASK-122
  - >-
    https://github.com/FurinyaWorks/Slay-the-Heavens/tree/856a650ecc2feec111e2f904c326b1b587a5cf3a
documentation:
  - docs/specs/workflow/spdd-governance.md
  - docs/PLATFORM_LOAD.md
priority: high
type: feature
ordinal: 239000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
REASONS Full · Soul II 全流程可玩交付

**Builder**：Codex 主控负责范围与验收统筹。集成 Builder 负责本 Canvas、Git 和 PR。流程 Builder 负责 Session、结算与强制选牌入口。规则 Builder 负责 Domain、规则数据与对应测试。表现 Builder 负责 HUD、说明层及相关投影和规格。战斗动效待分配后登记。离线试玩与独立复审使用独立执行者及仓库外证据。
**WriteScope**：`src/lua/app/session.lua`、`src/lua/ui/view_menu.lua` 与经协调接续的选牌界面由流程 Builder 负责；`src/lua/domain/`、规则配置与领域测试由规则 Builder 负责；`src/ui/spec.mjs`、主题和 `vm_battle.lua` / `view_battle.lua` 的 HUD 入口由表现 Builder 负责。共享文件先明确交接再写入。集成 Builder 维护本任务记录。

### R — Requirements
从 Project Reborn 正式入口让岩系旅行者三幕 51 层自然跑通，并在最终候选复验岩系旅行者与候选开关内的伊涅芙。覆盖正常开局、房间交互、战斗、奖励、结算重试与重开。保留现有立绘、卡框、卡图、手牌拖尾、分页浏览、结算壳、存档架构和公开角色白名单。视频参考用于信息层级、通用交互、节奏和可观察反馈；实现沿用项目现有或已授权千星资产。第三方游戏专有界面、图标、美术、音频及独有内容的复刻不纳入交付，相关需求保留范围记录。原版配平、职业与玩法的既有授权范围不扩张。

### E — Entities
Domain 持有 Run、Combat、卡实例、各牌堆、费用、状态、规则、随机流与真实结算。Session 持有屏态、翻页排序、条件存档与统一结算；选择候选与约束沿现有战斗决策链。ViewModel 只读投影。resource_mgr 独占原生控件生命周期，motion 与 flight 消费真实 UID 和事件。

### A — Approach
先继承 Wave 1 现有成果，再修复正常入口、规则缺口及保存请求身份。按已授权 UI 资产对齐可用信息和反馈。角色整体位移、轻缩放和受击用于动作提示；刀光、重击与拖尾继续由技能效果驱动。消耗与弃牌保留不同生命周期，事件驱动格挡、血量和声音。采用可复用表现家族，复验切页与回收。分片施工在 CP-1 / CP-2 各验证一份准确提交。

### S — Structure
遵守 platform → ui → app → domain → content 的五层 DAG。继续使用现有 `src/ui/spec.mjs`、`view_*`、`Session`、`commands`、表现配置与编译通道。保持单活动页、销毁确认后挂载及覆盖层关闭即释放。生成产物由源配置构建。

### O — Operations
- 基线：develop `507d57808666cd9f7f86f9f02a3da8fc7deebdc1` 与 Wave 1 `856a650ecc2feec111e2f904c326b1b587a5cf3a` 已合入隔离分支 `feature/soul-ii-playable-delivery`。集成基线 `bfa28e0ff04b56d87d4c7ef70634e513c45d3002`，树 `aa3e281ba01c8d87b140998e21d930795e5ef88b`。Wave 1 历史结论以 TASK-122 为准。
- CP-1：对账已有参考与页面，修规则、结算重试与存档请求身份，验证项目资产下的 HUD / 交互和预算；取得岩系旅行者自然三幕完整局后记 CP-1 完整身份。
- CP-2：扩展获准的卡牌流转、战斗事件、怪物退场和场景声音，复核各片后统一回归，双角色自然完整局、构建、验证记录及可审阅 PR 绑定同一候选。

### N — Norms
用正常 UI 输入推进完整局，离线宿主、纯规则回放、官方客户端和真机分别记录。真实证据注明命令、角色、配置、源码身份与覆盖，过程材料留仓库外。保留既有断言及作品内规则与资产许可。

### S — Safeguards
保留直属控件 60、字号 14、关卡 20 MB、服务器 3 MB 限制和正式 RC 19 MB 内部约束。开发候选报告所有场景实际峰值，正式发布活体门线为 2000。只操作副本。官方编辑器导入、GIL 读回、音频/画面实测、PC 与手机须以同候选证据登记。正式平台发布由 Owner 单独操作。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 岩系旅行者从正式菜单，经正常 UI 输入打通三幕 51 层到结算并重开，CP-1 绑定录制和准确提交。
- [ ] #2 正常 UI 覆盖关键房间、强制选择、购买及资源不足、跳过、领取、完成、失败重开与存档 ACK 迟到/重复/超时，关键成本与奖励仅结算一次。
- [ ] #3 当前可用牌池与实际能力规则通过可复现检查，合法事件驱动的卡牌、生命、格挡、意图和声音反馈一致。
- [ ] #4 最终候选复验岩系旅行者与伊涅芙授权路线，提供真实完整局证据并独立评审，参考、例外和待验按页面记录。
- [ ] #5 默认与双角色构建、DAG、回归、Host 压力及释放验证有可核查输出，登记全页面峰值、直属子控件及正式发布预算状态。
- [ ] #6 记录 CP-1、CP-2、最终 HEAD/BASE/树、候选配置、PR、GIL 产物身份或具体工具阻塞，并原样登记未做的官方 PC 与手机验收。
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
本轮附件明确授权持续实施，CP-1 / CP-2 是可独立验证的提交，不以旧 Wave 1 的推广等待作为本轮施工阻塞。TASK-122 原人工和官方验收保留。当前音画成品、可导入原生 GIL、官方导入/ready、官方容量、PC 与手机均待测。

离线试玩 Builder 从本轮批准范围独立推导黑盒验收。用固定 SHA 的候选在 MockHost 上经真实注册的可见控件点击与拖拽，从标题选角并配置种子、确认开场祝福，顺序玩到三幕 51 层。真实胜利后返回标题并重开。轨迹保留逐层进房、卡牌 UID 与结果、药水识别/使用和槽位扣除、原生胜利信号及资源回收。以可重放的新日志验证该局自然操作过程。

CP-1 写入分工。流程负责 Session、commands、vm_battle、vm_node、run、rooms、entry、view_menu 与 view_battle 的流程接线及对应 Host 断言。规则负责 data/reborn 授权卡/规则数据与 domain 的 action_queue、actor、cards、combat、effects、events、run，附定向领域回归。表现负责 spec、commands、Session、两处 VM、events、controller、view_node、view_battle、hand_input 的界面分片及 Host 覆盖。集成负责 Backlog 与构建/Host 精确模板数量断言。共享路径经协调按具体变更段收口。

Wave 1 集成基线在隔离环境的 npm test 全部通过，DAG 48 模块/129 边/零环/零逆向，Domain 701/701，黄金回放 380/380，Host 默认峰值 1758、双角色 1772、直属上限 60、关闭后归零。默认和双角色基线原生 GIL 均由真实副本装配、读回，以提取 Lua 在 MockHost 通过图及启动、选角、返回、销毁冒烟。基线的通过仅归属 bfa28e0ff04b56d87d4c7ef70634e513c45d3002。官方导入、ready、容量及设备仍待验。

CP-1 冻结候选 e76433944de8bb47a76942ffca3c86dfa9490af6，树 7190cb34ded8206dcd957c9025f9abf554d2465c。默认/双角色 bundle 已封存，默认 S/T/D 为 10/1002/1012，双角色为 10/1009/1019。整局验收按固定候选的实际胜利日志判定。

CP-2 接入独立动效提交 4d17b7294ca88e4232643fd13481e22b6cbd06e6（炭灰、受击/格挡时间点、怪物退场和跨页回收）及规则提交 561167653b5cbf7e88d4604a18432caea09cca34（事件可用项、Runic Dome、第二幕稳定遭遇 ID）。组合默认/双角色 T 为 1010/1017，炭灰模板增加 8 个定义控件。离线源码、物理 GIL、官方实测和正式发布状态独立确认。
<!-- SECTION:NOTES:END -->

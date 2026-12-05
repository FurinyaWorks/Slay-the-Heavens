---
name: ugc-asset-search
description: Search and verify official Miliastra Wonderland (千星奇域) assets across all 5 public OSS catalogs — 2D SFX (SoundEffectPlayer), 2D UI VFX (Public/UIVfx), Static UI Images (Public/CustomUIImage), BGM (BgmPlayer), and 3D World VFX (EffectPlayer) — with zero ID hallucination.
---

# 千星奇域官方素材检索（`ugc-asset-search`）

在向 `data/presentation/ui_theme.json`、`data/presentation/native_bgm.json` 或原生布局脚本引入任何官方素材 ID 前，必须使用本 Skill 的只读 CLI 检索并核对真实编号，禁止凭记忆臆造 ID。

## 5 个官方目录与作用域隔离

| Catalog | 官方 OSS 路径 | 原生控件 / API | 重要约束 |
| --- | --- | --- | --- |
| `sound` | `SoundEffectPlayer/data.json` | `game.PlayAudio2D(id)` | 2D 音效，无按次音量参数 |
| `uivfx` | `Public/UIVfx/data.json` | `UIAnimationControl` (`scope:"ui"`) / `FullscreenUIAnimationControl` (`scope:"screen"`) | `ui` 支持 `layer`（`AboveAllControls`/`BelowAllControls`）；`screen` **无 `layer` 字段**；有自带音效时默认设 `playSoundEffect:false` 避免与 `PlayAudio2D` 叠音 |
| `image` | `Public/CustomUIImage/data.json` | `control:SetImage(Enum.ImageSource.StaticReference, id)` | 必须落在 `scripts/build-ui-theme.mjs` 的 `imageRanges` 内；`100001..100006` 省略 `imageType` |
| `bgm` | `BgmPlayer/data.json` | 服务端节点图 `modifyPlayerBackgroundMusic` | 仅 BGM |
| `effect` | `EffectPlayer/data.json` | 3D 世界特效 | **严禁**把 3D `effect` ID 填入 `UIAnimationControl` / `FullscreenUIAnimationControl` |

## 常用命令（Node.js 22+，零外部依赖）

默认缓存目录为 `~/.cache/ugc-asset-search-v1/oss-catalogs`（可用 `--cache-dir <DIR>` 或 `UGC_ASSET_CACHE_DIR` 指定）。

```bash
# 1. 同步全部 5 个官方目录到本地缓存（也可指定 --catalog sound|uivfx|image|bgm|effect）
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs sync

# 2. 离线检索（支持中文/英文关键词、作用域、分类、循环、音效过滤）
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog sound --query "护盾碎裂" --limit 10
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog uivfx --scope ui --query "火" --limit 10
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog uivfx --scope screen --limit 10
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog image --category 17 --limit 20
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog bgm --query "战斗" --limit 10
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs search --offline --catalog effect --query "火" --limit 5

# 3. 精确核对 ID（不存在时返回 found:false，绝不编造）
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs details --offline --id sound:50039,uivfx:10001113,image:110038

# 4. 校验项目 SSOT 主题注册表（核对 ui_theme.json 中所有 sound / image / icon / uiVfx ID）
node .codebuddy/skills/ugc-asset-search/scripts/search.mjs verify-theme --offline --theme data/presentation/ui_theme.json
```

## 登记规范

1. 任何新增官方 ID 必须写入 `data/presentation/ui_theme.json`（经 `npm run build:theme` 生成 `build/lua/abyss_theme.lua`），严禁在业务逻辑模块里散落魔法数字。
2. 登记条目必须保留官方名称、语义用途、类别（`static_image` / `audio_2d` / `ui_vfx` / `fullscreen_vfx`）与验收状态（`oss_verified` / `sim_verified` / `native_unverified`）。
3. `src/lua/` 中所有 `core` 层纯规则模块禁止依赖 `abyss_theme` 或任何 UI/VFX 素材常量。

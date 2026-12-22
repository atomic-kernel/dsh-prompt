# 模块：cua

> Computer Use（CUA）的模型提示词：`cua_run_code` 工具声明、系统提示词段 `computer-use:dsh-cua`、`computer-use` skill，以及运行时提醒。它们由 `dsh-cua` 和 `dsh-cua-windows` 两个包产生。

| 项 | 内容 |
|---|---|
| DSH 版本 | `0.3.0-rc.4`，npm 安装，Windows，profile `web`，系统输入已允许 |
| 状态 | 已写入 DSH，待重启后验证 |
| 大小 | 模型看到的常驻文本从 39685 字符降到 20624 字符，约减少 48% |

## 文件

| 文件 | 内容 |
|---|---|
| [baseline.md](baseline.md) | 原文档案：四层提示词与运行时提醒的逐字记录、来源索引 |
| [rewrite.md](rewrite.md) | 重写稿：判定口径、块 A 与块 B 的正文、删除清单、边界判定 |
| [apply/patch.json](apply/patch.json) | 写入清单：用块 B 覆盖 `dsh-cua` 的 `formatGuidance` |
| `apply/*.anchor.txt`、`apply/*.replacement.txt` | 被替换的原始代码与替换后的代码 |
| `apply/backups/` | 写入时保存的原文件，`revert` 用它恢复 |
| [field-test.md](field-test.md) | 实测记录：各操作能否后台静默执行，会抢前台或需要前台的操作，复现方法 |

## 写入 DSH 的内容

| 重写稿中的内容 | 写入方式 | 状态 |
|---|---|---|
| 块 B：只含使用方法的系统提示词段 | 覆盖 `dsh-cua` 中 `formatGuidance` 的输出，`lib/index.js` 与 `src/index.ts` 都已改 | 已写入，`status` 复核通过 |
| 删除 `computer-use` skill | profile 的 `cordis.patch.yml` 给 `cua-windows` 加 `offerSkill: false` | 已写入，`dsh web --dump-config` 已确认 |
| 块 A：`cua_run_code` 工具描述，删去 2 句流程 | 没有写入 | 见下文 |

块 A 没有写入。工具描述由 `dsh-tool-registry-ptc` 和 `dsh-ptc-runtime-node` 生成，所有程序工具共用，改它会同时影响其它工具，而它只比原文少两句流程。确实要改时，那两句在 `dsh-tool-registry-ptc/src/ptc.ts:129` 的 `escalationGuidance` 里。

写入的正文不再随配置变化。`maxElements`、`maxDepth`、`maxClickHoldMs` 和安静间隔的毫秒数，都按写入时的配置固定在正文里；改了这些配置，要先修改 `rewrite.md`，再运行 `apply`。

## 决策记录

判定标准见 [docs/method.md](../../docs/method.md)。重写时做了四个判断：

- **Skill 整体删除。** `computer-use` skill 的目录摘要和正文都是流程或约束，没有保留任何内容。
- **四级干扰分类删除。** 取而代之的是一段说明各动作对桌面有什么影响的文字，例如 `app.activate()` 会抢焦点，`window.show()` 不会。
- **错误码只保留含义。** 例如 `FOREGROUND_REQUIRED` 只说明它表示什么状态，不再写恢复步骤。
- **带“不要”或“只能”语气但保留的条目。** REPL 的语法限制、绝对坐标必须有截图等，去掉后调用会失败，所以算使用方法。完整清单见 [rewrite.md](rewrite.md) 第 4 节。

## 写入记录

| 日期 | 操作 | 结果 |
|---|---|---|
| 2026-12-22 | `node tools/patch.mjs apply cua` | `lib/index.js` 与 `src/index.ts` 已覆盖，原文件保存在 `apply/backups/` |
| 2026-12-22 | profile 的 `cordis.patch.yml` 加入 `cua-windows` 补丁 | `dsh web --dump-config` 确认 `offerSkill: false`；当前会话的 skill 目录随即不再包含 `computer-use` |
| | 重启 DSH 后验证 | 待办 |

## 重启后要验证的事

1. `node tools/patch.mjs status cua`：两项都显示“已写入，文本与重写稿一致”。
2. 新开一个会话，系统提示词的 `computer-use:dsh-cua` 一段包含 `What an action does to the desktop:`，不包含 `four levels of disruption`。
3. 新会话的 skill 目录里没有 `computer-use`。

验证通过后，把本页顶部的状态改为“已验证”，并在写入记录里补一行。

## 原文没有写到的事实

2026-12-22 的实测（见 [field-test.md](field-test.md)）得出三条原文没有写到的事实，已按 [docs/method.md](../../docs/method.md) “原文没有写到的事实”写入块 B：

- `setValue` 和 `performAction` 会把目标窗口带到前台
- `typeText` 把文字送进目标窗口的输入焦点处，不改变前台窗口
- `scroll` 需要目标窗口在前台

原文 “What an action does to the desktop” 说可访问性树操作在后台运行、不取焦点，与 `setValue` 和 `performAction` 的实测结果不一致。处理方式是保留原文，在其后用一句话写明例外。

块 B 改动后还没有运行 `apply`，已写入 DSH 的文本仍是改动前的版本。

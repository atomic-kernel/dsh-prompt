# 模块索引

每个模块一个目录，里面放着这个模块的提示词原文、重写稿和写入材料。

| 模块 | 对应的提示词 | DSH 版本 | 状态 |
|---|---|---|---|
| [cua](cua/README.md) | Computer Use：`cua_run_code` 工具声明、系统提示词段 `computer-use:dsh-cua`、`computer-use` skill | `0.3.0-rc.4` | 已写入 DSH，待重启后验证 |

新模块用 `node tools/patch.mjs new <模块名>` 创建，它会复制 `modules/_template/`。各文件的职责见[模块模板](_template/README.md)。

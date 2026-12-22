# dsh 内置提示词优化工程

重写 DSH（DeepSeek Harness）进入模型上下文的系统提示词：只保留“怎么才能用”，也就是使用方法；删除“应该怎么用”，也就是流程与约束。

仓库面向 AI agent。读完本页就能接手一个已有模块，或者新建一个模块。

当前基线是 DSH `0.3.0-rc.4`，npm 安装，Windows，profile 为 `web`。其它版本里提示词的位置会变，重写方法不变。

## 目录

| 路径 | 内容 |
|---|---|
| [docs/method.md](docs/method.md) | 判定标准与重写方法 |
| [docs/dsh-0.3.0-rc.4.md](docs/dsh-0.3.0-rc.4.md) | 这个版本里提示词从哪里进入模型，怎么写入 DSH，怎么验证和回滚 |
| [modules/](modules/README.md) | 每个模块一个目录：`baseline.md` 是原文档案，`rewrite.md` 是重写稿，`README.md` 记录状态与决策，`apply/` 是写入材料 |
| [modules/_template/](modules/_template/README.md) | 新模块的模板 |
| [tools/patch.mjs](tools/patch.mjs) | 把重写稿覆盖写入 DSH 代码：`new`、`status`、`apply`、`revert` |

## 模块状态

| 模块 | 状态 |
|---|---|
| [cua](modules/cua/README.md) | 已写入 DSH，待重启后验证 |

## 上手步骤

1. 读 [docs/method.md](docs/method.md) 和 [docs/dsh-0.3.0-rc.4.md)。
2. 接着做一个已有模块：读 `modules/<模块>/README.md`，再运行 `node tools/patch.mjs status <模块>` 看当前状态。
3. 新建一个模块：运行 `node tools/patch.mjs new <模块名>`，然后按模板里 `README.md` 的顺序，依次完成 `baseline.md`、`rewrite.md`、`apply/patch.json`。
4. 写入 DSH：按 [docs/dsh-0.3.0-rc.4.md](docs/dsh-0.3.0-rc.4.md) 第 4 节操作。

## 规则

- 写入 DSH 安装目录和 profile，必须在人明确要求之后进行。
- 覆盖代码只用 `tools/patch.mjs`。它会备份原文件、检查语法、回读比对；手改没有这些保护。
- 不要在 DSH 会话里重启 DSH，那会结束当前会话。重启由人来做，重启后才算验证完成。
- DSH 升级后，代码覆盖会被覆盖掉。先运行 `status`，提示找不到锚点就重新对照原文。

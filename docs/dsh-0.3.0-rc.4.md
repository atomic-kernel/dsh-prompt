# DSH 0.3.0-rc.4：提示词在哪里，怎么写入

本文只针对 DSH `0.3.0-rc.4`。其它版本的文件位置和代码会变，做法不变：找到产生这段文本的最后一环，用精确锚点替换。

## 1. 安装布局

| 东西 | 位置 | 说明 |
|---|---|---|
| DSH 安装目录 | `%APPDATA%\npm\node_modules\@deepseek-ai\dsh` | DSH 会话里是环境变量 `DSH_INSTALL_DIR`；版本看其中的 `package.json` |
| DSH 包 | 安装目录下 `node_modules\@deepseek-ai\<包名>\` | `src\*.ts` 是随包发布的源码，给人读；`lib\*.js` 是实际运行的代码，见包内 `package.json` 的 `main` 和 `exports` |
| profile | `~\.dsh\profiles\web\` | DSH 会话里是环境变量 `DSH_PROFILE_DIR` |
| 用户的补丁层 | profile 下的 `cordis.patch.yml` | 可以改，见 4.1 |
| 生成的入口文件 | profile 下的 `cordis.yml` | DSH 每次启动都会重写，不要改 |

改 `src` 不会生效，必须改 `lib`。本仓库两个都改，让读源码的人看到的内容与实际运行的一致。

## 2. 提示词进入模型的四条路径

| 路径 | 何时进入上下文 | rc.4 中的位置 |
|---|---|---|
| 工具声明：工具的 description 和参数 schema | 随每次请求发送 | 各工具的注册处。`cua_run_code` 这类程序工具由 `dsh-tool-registry-ptc/src/ptc.ts:883-906` 拼接：工具自带的几句话，加运行时的执行说明（`dsh-ptc-runtime-node/src/execution.ts`），加工作目录规则和沙箱提权规则 |
| 系统提示词段 | 工具可用时每轮注入 | 工具注册时带上 `guidance`，`dsh-tools/src/index.ts:162-195` 会同时登记一个段，默认名是 `tool:<工具名>`，也可以自定义名字和排序 |
| Skill | 目录摘要每个模型步骤前注入；正文在调用 `skill({name})` 时返回 | provider 调用 `ctx.skills.register(...)`，例如 `dsh-cua/src/skill.ts` |
| 运行时提醒 | 特定事件发生后，以 `<system-reminder>` 出现 | 由运行时生成，不是常驻文本；要改只能改生成它的代码 |

路径中的位置都相对于安装目录下 `node_modules\@deepseek-ai\` 中对应的包。

## 3. 找到某个模块的覆盖点

1. 从模型看到的文本里挑一句独特的英文。
2. 在安装目录的 `node_modules\@deepseek-ai\` 下搜索，只搜 `lib\*.js`，因为那才是实际运行的代码。搜到后，读同一个包里 `src\` 下的对应文件，它更好读。
3. 判断这段文本是一个固定字符串，还是由函数拼接出来的。拼接的要顺着调用链找到最后一环：它的返回值之后不再被加工。CUA 的例子是 `dsh-cua/src/index.ts:312-318` 的 `formatGuidance`。
4. 看这个包的配置里有没有能改变这段文本的开关，通常在 `src\index.ts` 或 `src\config.ts`。有就用配置，见 4.1。
5. 确认这个包在 profile 里以哪个 id 挂载。组合后的完整条目树可以用 `dsh web --dump-config` 查看。这条命令会先重写 profile 的 `cordis.yml`，在只读沙箱里会被拒绝，要在沙箱外运行。

## 4. 写入

### 4.1 用配置

只要配置里有对应的开关，就用配置，不要改代码。开关写在 profile 的 `cordis.patch.yml` 里，它是一个 YAML 数组，每条补丁用 `id` 指向组合树里已有的条目：

```yaml
- id: cua-windows
  name: "@deepseek-ai/dsh-cua-windows"
  config:
    agentPreset: ptc
    offerSkill: false
```

三条规则：

- `config` 是整体替换，不是合并。原来有的字段要全部重写一遍，上例中的 `agentPreset: ptc` 就是为了这个。
- `name` 用来确认条目的包名，避免改错条目。
- `id` 找不到对应条目时，DSH 只给出警告并跳过，不会报错。所以写完要用 `dsh web --dump-config` 确认配置已生效。

### 4.2 覆盖代码

没有配置开关的文本，用 `tools/patch.mjs` 覆盖产生它的代码。以 CUA 为例：

```sh
node tools/patch.mjs status cua     # 查看状态，不修改文件
node tools/patch.mjs apply cua      # 写入
node tools/patch.mjs revert cua     # 恢复
```

不在 DSH 会话里运行时，用 `--dsh-dir <安装目录>` 指定位置。

脚本读取模块的 `apply/patch.json`：

| 字段 | 内容 |
|---|---|
| `dshVersion` | 锚点所对应的 DSH 版本 |
| `text` | 从重写稿里取第几个 `text` 代码块作为要写入的正文 |
| `targets[].file` | 目标文件，相对于 DSH 安装目录 |
| `targets[].anchor` | 被替换的原始代码，在目标文件里必须恰好出现一次 |
| `targets[].replacement` | 替换后的代码，其中的 `{{TEXT}}` 会换成正文的字符串字面量 |
| `targets[].syntaxCheck` | 为 `true` 时，写入后运行 `node --check` 检查语法 |

`apply` 对每个目标依次做五件事：

1. 已经写过补丁的，先从备份恢复原文件。
2. 确认锚点恰好出现一次。出现 0 次或多次就停止，这说明 DSH 的代码变了。
3. 把原文件备份到 `apply/backups/`。
4. 用替换文本覆盖锚点。
5. 做语法检查，再回读文件，确认其中的正文与重写稿一致。任何一步失败都立即恢复原文件。

**提取锚点。** 锚点必须与目标文件逐字一致，包括缩进，所以不要手抄，用脚本按起止行提取：

```js
// 存为 extract-anchor.mjs：node extract-anchor.mjs <目标文件> <起始行内容> <结束行内容> <输出文件>
import fs from 'node:fs'
const [file, start, end, out] = process.argv.slice(2)
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
const i = lines.indexOf(start)
const j = lines.findIndex((line, k) => k >= i && line === end)
if (i < 0 || j < 0) throw new Error('找不到起止行')
fs.writeFileSync(out, lines.slice(i, j + 1).join('\n') + '\n')
```

起始行填被替换代码的第一行，结束行填它的最后一行。

**手工做的等价步骤。** 了解脚本做了什么即可，实际操作请用脚本：

1. 备份目标文件。
2. 在目标文件里找到锚点，确认它只出现一次。
3. 用替换文本覆盖锚点，把 `{{TEXT}}` 换成正文经 `JSON.stringify` 得到的字符串字面量。
4. 运行 `node --check <目标文件>`。
5. 回读文件，确认正文与重写稿一致。

### 4.3 不要做的事

- 不要为了一个模块去改多个模块共用的代码。例如 `cua_run_code` 的工具描述由 `dsh-tool-registry-ptc` 和 `dsh-ptc-runtime-node` 生成，所有程序工具共用，改它会同时影响其它工具。确实要改时，先确认影响范围。
- 不要绕过脚本手改 `lib`。脚本会备份、检查语法、回读比对，手改没有这些保护。

## 5. 生效与验证

改 `lib` 和 profile 都要重启 DSH 才生效。不要在 DSH 会话里重启，那会结束当前会话；由人重启。

重启后验证三件事：

1. 代码覆盖仍然有效：`node tools/patch.mjs status <模块>`，每一项都应显示“已写入，文本与重写稿一致”。
2. 模型确实收到了新文本：新开一个会话，查看系统提示词里对应的段。以 CUA 为例，`computer-use:dsh-cua` 这一段应以 `What an action does to the desktop:` 开头的段落出现，并且不再出现 `four levels of disruption`。
3. 配置已生效：`dsh web --dump-config` 里对应条目的 `config` 包含新字段；以 CUA 为例，skill 目录里不再有 `computer-use`。

把验证结果记入模块 `README.md` 的写入记录。

## 6. 回滚

1. 恢复代码：`node tools/patch.mjs revert <模块>`。
2. 删除 `cordis.patch.yml` 里为这个模块添加的补丁条目。
3. 重启 DSH。

## 7. DSH 升级后

升级会用新文件覆盖 `lib` 和 `src`，代码覆盖随之丢失；profile 里的配置补丁不受影响，但字段可能随版本变化。升级后：

1. 运行 `node tools/patch.mjs status <模块>`。提示找不到锚点，说明产生这段文本的代码变了。
2. 重新采集原文，更新 `baseline.md`，确认重写口径仍然适用。
3. 更新 `rewrite.md`、锚点和 `patch.json` 里的 `dshVersion`，再运行 `apply`。

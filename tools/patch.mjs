#!/usr/bin/env node
// 把模块重写稿中的一个文本块，覆盖写入 DSH 安装目录里某个文件的精确锚点位置。
//
//   node tools/patch.mjs new <module>       从 modules/_template 复制出一个新模块
//   node tools/patch.mjs status [module]    查看写入状态（不修改任何文件）
//   node tools/patch.mjs apply <module>     备份 -> 锚点替换 -> 语法检查 -> 回读比对
//   node tools/patch.mjs revert <module>    从备份恢复原文件
//
// DSH 安装目录：--dsh-dir <路径>，或环境变量 DSH_INSTALL_DIR。
// 每个模块的写入清单在 modules/<module>/apply/patch.json，格式见 modules/_template/apply/patch.json。
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const modulesDir = path.join(repoRoot, 'modules')
const templateDir = path.join(modulesDir, '_template')
const markerPrefix = (module) => `dsh-prompt-rewrite: ${module}/`

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  if (i < 0) return undefined
  const inline = args.find((a) => a.startsWith(`--${name}=`))
  return inline ? inline.slice(name.length + 3) : args[i + 1]
}
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--dsh-dir')
const command = positional[0]
const moduleName = positional[1]

const fail = (message) => {
  console.error(`错误：${message}`)
  process.exit(1)
}

const resolveDshDir = () => {
  const dir = flag('dsh-dir') ?? process.env.DSH_INSTALL_DIR
  if (!dir) fail('找不到 DSH 安装目录。请用 --dsh-dir <路径> 或设置环境变量 DSH_INSTALL_DIR。')
  if (!fs.existsSync(path.join(dir, 'package.json'))) fail(`DSH 安装目录不对：${dir}`)
  return dir
}

const listModules = () =>
  fs.readdirSync(modulesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => d.name)

/** 取出 Markdown 里所有以四个反引号包裹的 text 代码块，按出现顺序编号（从 1 开始）。 */
const extractBlocks = (markdown) =>
  [...markdown.matchAll(/^````text\r?\n([\s\S]*?)\r?\n````/gm)].map((m) => m[1])

const toLf = (text) => text.replace(/\r\n/g, '\n')
const usesCrlf = (text) => text.includes('\r\n') && !/[^\r]\n/.test(text)
const count = (haystack, needle) => haystack.split(needle).length - 1

const loadPatch = (module) => {
  const dir = path.join(modulesDir, module, 'apply')
  const file = path.join(dir, 'patch.json')
  if (!fs.existsSync(file)) fail(`模块 ${module} 没有 apply/patch.json。`)
  const patch = JSON.parse(fs.readFileSync(file, 'utf8'))
  patch.dir = dir
  patch.backups = path.join(dir, 'backups')
  return patch
}

const loadText = (patch) => {
  const markdown = fs.readFileSync(path.resolve(patch.dir, patch.text.file), 'utf8')
  const blocks = extractBlocks(markdown)
  const block = blocks[patch.text.block - 1]
  if (block === undefined) fail(`${patch.text.file} 里没有第 ${patch.text.block} 个 text 代码块。`)
  return block
}

const readLocal = (patch, name) => toLf(fs.readFileSync(path.join(patch.dir, name), 'utf8')).replace(/\n$/, '')
const backupPath = (patch, target) => path.join(patch.backups, `${target.id}--${path.basename(target.file)}.orig`)

const inspectTarget = (patch, target, dshDir, text) => {
  const file = path.join(dshDir, target.file)
  if (!fs.existsSync(file)) return { state: 'missing-file', file }
  const current = toLf(fs.readFileSync(file, 'utf8'))
  if (current.includes(markerPrefix(patch.module))) {
    const upToDate = text === undefined || current.includes(JSON.stringify(text))
    return { state: upToDate ? 'applied' : 'outdated', file, current }
  }
  const anchors = count(current, readLocal(patch, target.anchor))
  return { state: anchors === 1 ? 'pending' : 'anchor-missing', file, current, anchors }
}

const writeTarget = (file, current, next) => {
  fs.writeFileSync(file, usesCrlf(current) ? next.replace(/\n/g, '\r\n') : next, 'utf8')
}

const restore = (patch, target) => {
  const backup = backupPath(patch, target)
  if (!fs.existsSync(backup)) fail(`${target.file} 已打过补丁，但找不到备份 ${backup}；无法安全恢复。`)
  fs.copyFileSync(backup, path.join(resolveDshDir(), target.file))
}

const applyTarget = (patch, target, dshDir, text) => {
  let state = inspectTarget(patch, target, dshDir, text)
  if (state.state === 'missing-file') fail(`目标文件不存在：${state.file}`)
  if (state.state === 'applied') return console.log(`  [${target.id}] 已是最新，跳过`)
  if (state.state === 'outdated') {
    restore(patch, target)
    state = inspectTarget(patch, target, dshDir, text)
    console.log(`  [${target.id}] 已从备份恢复原文件，准备写入新的文本`)
  }
  if (state.state === 'anchor-missing') {
    fail(`${target.file} 里锚点出现 ${state.anchors} 次（需要恰好 1 次）。DSH 版本可能已变化，请重新核对锚点。`)
  }
  fs.mkdirSync(patch.backups, { recursive: true })
  const backup = backupPath(patch, target)
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, fs.readFileSync(state.file))
  const anchor = readLocal(patch, target.anchor)
  const replacement = readLocal(patch, target.replacement).replace('{{TEXT}}', () => JSON.stringify(text))
  const next = state.current.replace(anchor, () => replacement)
  writeTarget(state.file, state.current, next)
  if (target.syntaxCheck) {
    const check = spawnSync(process.execPath, ['--check', state.file], { encoding: 'utf8' })
    if (check.status !== 0) {
      fs.copyFileSync(backup, state.file)
      fail(`写入后语法检查失败，已恢复原文件：\n${check.stderr}`)
    }
  }
  if (!toLf(fs.readFileSync(state.file, 'utf8')).includes(JSON.stringify(text))) {
    fs.copyFileSync(backup, state.file)
    fail(`回读比对失败，已恢复原文件：${state.file}`)
  }
  console.log(`  [${target.id}] 已写入 ${target.file}（备份：${path.relative(repoRoot, backup)}）`)
}

const runStatus = (module, dshDir) => {
  const patch = loadPatch(module)
  const text = loadText(patch)
  const labels = {
    applied: '已写入，文本与重写稿一致',
    outdated: '已写入，但重写稿已更新 -> 重新运行 apply',
    pending: '未写入，锚点已就位 -> 运行 apply',
    'anchor-missing': '未写入，找不到唯一锚点 -> 检查锚点文件是否已填写；DSH 升级后需重新对照',
    'missing-file': '未写入，目标文件不存在 -> 检查 patch.json 的 file 是否已填写，或 DSH 版本已变化',
  }
  console.log(`${module}（DSH ${patch.dshVersion}，块 ${patch.text.block} 共 ${text.length} 字符）`)
  for (const target of patch.targets) {
    const { state } = inspectTarget(patch, target, dshDir, text)
    console.log(`  [${target.id}] ${labels[state]}  ${target.file}`)
  }
}

const runApply = (module, dshDir) => {
  const patch = loadPatch(module)
  const text = loadText(patch)
  console.log(`写入 ${module}（DSH ${patch.dshVersion}）：${patch.description}`)
  for (const target of patch.targets) applyTarget(patch, target, dshDir, text)
  console.log('完成。改动在重启 DSH 后生效；重启后再运行 status 复核。')
}

const runRevert = (module, dshDir) => {
  const patch = loadPatch(module)
  for (const target of patch.targets) {
    const { state } = inspectTarget(patch, target, dshDir)
    if (state !== 'applied' && state !== 'outdated') {
      console.log(`  [${target.id}] 未写入，跳过`)
      continue
    }
    restore(patch, target)
    console.log(`  [${target.id}] 已恢复原文件`)
  }
  console.log('完成。profile 里的配置补丁不在此脚本范围内，需要手动删除，见模块 README。')
}

const runNew = (module) => {
  if (!module || module.startsWith('_')) fail('用法：node tools/patch.mjs new <模块名>')
  const dest = path.join(modulesDir, module)
  if (fs.existsSync(dest)) fail(`modules/${module} 已存在。`)
  fs.cpSync(templateDir, dest, { recursive: true })
  for (const file of fs.readdirSync(dest, { recursive: true })) {
    const full = path.join(dest, file)
    if (!fs.statSync(full).isFile()) continue
    fs.writeFileSync(full, fs.readFileSync(full, 'utf8').replaceAll('{{module}}', module))
  }
  console.log(`已创建 modules/${module}，接下来按其中的 README.md 逐步填写。`)
}

if (command === 'new') runNew(moduleName)
else if (command === 'status' || command === 'apply' || command === 'revert') {
  const dshDir = resolveDshDir()
  const modules = moduleName ? [moduleName] : listModules()
  if (modules.length === 0) fail('没有指定模块，modules/ 下也没有模块。')
  for (const module of modules) {
    if (command === 'status') runStatus(module, dshDir)
    else if (command === 'apply') runApply(module, dshDir)
    else runRevert(module, dshDir)
  }
} else {
  console.log('用法：node tools/patch.mjs <new|status|apply|revert> [module] [--dsh-dir <路径>]')
  process.exit(command ? 1 : 0)
}

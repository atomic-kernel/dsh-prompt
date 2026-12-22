# cua 实测记录：哪些操作可以在后台静默执行

> 2026-12-22 在 Windows 上实测，DSH `0.3.0-rc.4`，profile `web`，`systemInput: true`。测试对象是 Edge、Chrome 和 Windows Terminal 里的 PowerShell 窗口。
>
> 本文件只记录观察到的事实，不是提示词正文。它和 [rewrite.md](rewrite.md) 块 B 的关系见第 4 节。

## 1. 判定口径

| 判定 | 含义 |
|---|---|
| 后台静默 | 不把目标窗口带到前台，不占用系统鼠标键盘，用户同时操作电脑不受影响 |
| 抢前台 | 调用后目标窗口成为前台窗口；`foregroundChanged` 报告 `true` |
| 需要前台 | 目标窗口不在前台时调用被拒绝，返回 `FOREGROUND_REQUIRED`，不产生任何效果 |
| 等待用户停下 | 用户近期有键鼠输入时，调用先等待安静间隔，等待超时返回 `USER_ACTIVE`，不派发 |

“抢前台”的判定依据是 `foregroundChanged`，并按下面的方法排除了误判：先让另一个窗口在前台，再调用，看它是否报告变化。只调用一次、目标窗口原本就在前台时，`foregroundChanged` 为 `false` 不能说明它不抢前台。

## 2. 结果

### 2.1 可以后台静默执行

| 操作 | 实测对象 | 观察到的效果 |
|---|---|---|
| `getAccessibilityTree` | 全部窗口 | 可读；窗口在后台时，浏览器网页内容不出现在树里 |
| `getScreenshot` | 全部窗口 | 可截图；窗口最小化时返回 `WINDOW_MINIMIZED`；窗口被完全遮挡时网页区域为空白 |
| `listActions`、`getActionSchema` | PowerShell 窗口 | 可查询 |
| `cua.listApps`、`cua.findApps`、`cua.getState`、`app.getWindows` | 全部窗口 | 可查询 |
| `app.show`、`window.show` | Edge、Chrome | 在后台恢复最小化的窗口，`foregroundChanged` 为 `false` |
| `invoke` | 任务管理器、Edge、Chrome、PowerShell | 切换页签、最小化、滚动条的按钮都生效，不抢前台 |
| `click`（不带 `useSystemInput`） | 浏览器地址栏和标签栏、PowerShell | 生效，不抢前台；窗口最小化时返回 `INVALID_ARGUMENT` |
| `pressKey`（不带 `useSystemInput`） | 浏览器地址栏、PowerShell、Chrome 网页 | 单个按键生效，包括字母、数字、回车、退格、`PageUp`、`PageDown`；`Ctrl+L` 时灵时不灵，`F6` 无效 |
| `sendKeyEvent`（不带 `useSystemInput`） | PowerShell | 按下、松开各一次，字符出现在提示符后 |
| `typeText` | Chrome 地址栏、PowerShell | 文字进入目标窗口的输入焦点处，`foregroundChanged` 为 `false`；等待安静间隔，见 2.3 |
| `paste` | PowerShell | 文字进入目标窗口，`foregroundChanged` 为 `false`；覆盖系统剪贴板；等待安静间隔 |

### 2.2 会抢前台

| 操作 | 实测对象 | 观察到的效果 |
|---|---|---|
| `setValue` | Edge 地址栏、Chrome 地址栏 | 目标窗口在前台之外时，`foregroundChanged` 为 `true`；目标窗口在另一个虚拟桌面时，桌面随之切换 |
| `performAction`（`Invoke.Invoke`） | PowerShell 滚动条按钮 | 目标窗口在后台时，`foregroundChanged` 为 `true`，动作生效；随后对同一按钮调用 `invoke`，`foregroundChanged` 不报告变化 |
| `app.activate` | Edge | 用于把窗口切到前台 |

`performAction` 和 `invoke` 能执行同一个动作，区别是 `performAction` 抢前台，`invoke` 不抢。

### 2.3 等待用户停下

| 操作 | 等待规则 | 观察到的效果 |
|---|---|---|
| `typeText`、`paste`、`scroll` | 500 ms 内无键鼠输入，最多等 1000 ms | 用户持续输入时，每次约 1000 ms 后返回 `USER_ACTIVE` |
| 带 `useSystemInput: true` 的动作 | 同上 | 没有在用户输入时测试 |
| `app.activate`、启动应用 | 1000 ms 内无键盘输入，最多等 4000 ms | 没有在用户输入时测试 |

把 `inputGap.useSystemInput.quietForMs` 配置为 1 后，用户持续打字和移动鼠标时，`typeText` 每次都在 30 ms 内派发，用户输入的字符没有混入目标窗口。这个配置项的最小值是 1，不能设为 0。

### 2.4 需要前台

| 操作 | 观察到的效果 |
|---|---|
| `scroll` | 返回 `FOREGROUND_REQUIRED`，不滚动，不移动指针 |
| 带 `useSystemInput: true` 的 `mouseMove`、`drag` | 返回 `FOREGROUND_REQUIRED`，不移动指针 |

### 2.5 能派发但没有效果

| 操作 | 实测对象 | 观察到的效果 |
|---|---|---|
| `click`（不带 `useSystemInput`） | Chrome 网页里的输入框 | 目标没有获得焦点 |
| `drag`（不带 `useSystemInput`） | Chrome 滚动条、PowerShell 文本 | 派发成功，没有拖动效果 |
| `mouseMove` + `toggleMouse` + `mouseMove` + `toggleMouse`（不带 `useSystemInput`） | 同上 | 每一步都派发，`hoverRoute` 为 `window-message`，`systemPointerMoved` 为 `false`；没有拖动效果，包括分 20 小步移动 |

### 2.6 没有测到效果

| 操作 | 原因 |
|---|---|
| `selectText` | 目标控件返回 `UNSUPPORTED`；没有在支持选择的控件上测试 |
| `app.launch` | 会启动新程序，没有测试 |

## 3. 适用范围的限制

- 实测对象只有 Edge、Chrome 和 Windows Terminal，结论不一定适用于其他程序。
- 浏览器窗口在后台时，网页内容不绘制，也不出现在可访问性树里。窗口至少要在前面显示过一次，网页内容才会出现在树里。
- `typeText` 能把文字送进后台窗口，这一点和“系统输入只进入前台窗口”的直觉不同；它的投递机制没有查证。

## 4. 和提示词正文的关系

块 B 的 “What an action does to the desktop” 有一句：

> accessibility-tree operations and window-directed input sent without useSystemInput run in the background without restoring a window, taking focus, or using the system mouse or keyboard.

按本次实测，这句话对 `setValue` 和 `performAction` 不成立，它们属于可访问性树操作，但会把目标窗口带到前台。原文没有写明这一点，所以重写稿里也没有。是否在正文里补充，以及补充的措辞，需要人决定；本文件只提供依据。

第 2.3 节的等待规则和第 2.4 节的 `FOREGROUND_REQUIRED` 与正文一致。

## 5. 复现方法

| 要验证的结论 | 步骤 |
|---|---|
| `performAction` 抢前台 | 让任意窗口 A 在前台。对后台窗口 B 里的按钮调用 `performAction(id, 'Invoke.Invoke')`，`foregroundChanged` 为 `true`。再对同一按钮调用 `invoke(id)`，动作生效，不报告前台变化 |
| `setValue` 抢前台 | 同上，对后台窗口里的可写控件调用 `setValue(id, 'x')` |
| `typeText` 等待用户停下 | 用户持续打字和移动鼠标，对任意窗口调用 `typeText`，约 1000 ms 后返回 `USER_ACTIVE` |
| `scroll` 需要前台 | 对不在前台的窗口调用 `scroll`，返回 `FOREGROUND_REQUIRED` |

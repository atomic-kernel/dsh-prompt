# CUA 提示词重写版：只保留使用方法

> 基线：DSH `0.3.0-rc.4`。原文见同目录的 [baseline.md](baseline.md)，它逐字记录了进入模型上下文的 CUA 提示词；本文件是在其之上做的重写。判定标准见 [docs/method.md](../../docs/method.md)，写入 DSH 的情况见 [README.md](README.md)。
>
> 范围：只保留“怎么才能用”（使用方法），删除“应该怎么用”（流程与约束）。英文是提示词正文，可直接替换对应注入点；中文仅作编排说明。

## 0. 重写口径

| 判定 | 含义 | 例子 |
|---|---|---|
| 保留：使用方法 | 让一次调用能成立、结果能看懂的知识：签名、参数、返回值、前置条件、运行机制、平台支持范围、错误码与提醒的含义 | `maxDepth` 的取值范围；绝对坐标必须有截图；按下的键会跨程序保持 |
| 删除：流程 | 规定行为顺序的指令：先观察再操作、失败后怎样恢复、何时询问用户、结束时要汇报 | "Re-observe before you retry"；"ask first when…"；"Finish with a report…" |
| 删除：约束 | 与调用能否成立无关的行为限制：最小干扰、动作偏好顺序、只在某条件下才可用某方法、隐私与确认规则 | 四级干扰与 "least disruptive"；"prefer invoke over click"；Skill Part 3 |

判断标准只有一条：**删掉这句话，调用会不会失败，或者结果会不会看不懂？** 会，就属于使用方法；不会，就属于流程或约束。

## 1. 各层的处理结果

| baseline.md 中的层 | 处理 | 去向 |
|---|---|---|
| 1. `cua_run_code` 工具声明 | 原文几乎全是使用方法，只删 2 句流程 | 块 A |
| 2. 系统提示词段 `computer-use:dsh-cua` | 保留用法，删除流程与约束，按主题重排 | 块 B |
| 3. Runtime Skill `computer-use`（目录摘要与正文） | 整体删除；其中 4 处使用事实并入块 B | 见第 3 节 |
| 4. 运行中按条件追加的消息 | 保留含义，改写为机制说明 | 块 B 末尾的 Runtime notices |

## 2. 重写后的提示词正文

### 块 A：`cua_run_code` 工具描述

替换 baseline.md §1.3 的完整 description。与原文相比只删了两句流程：`Request wider access only after evidence of a denial.` 和 `Earlier effects may already have completed: inspect them before explicitly retrying.`

````text
Run a TypeScript program to observe and operate desktop applications. The global cua object is ready to use; retain application and window objects across calls. Call other session tools directly outside cua_run_code. Use inspect(...values) to display selected text and images. The program contains TypeScript REPL statements; only erasable syntax is accepted, with no enum or namespaces. Type annotations are advisory. Top-level declarations and await are supported; top-level return is not supported. Use inspect(...values) to display output. Do not use console. Use the raw form of a template literal only for short text whose backslashes must stay exactly as written, such as a regular expression; write other text, in particular file contents and commands, as ordinary strings. Write file contents as an array of quoted strings, one line each, joined with newlines; never as one template literal. The program runs in strict mode: assigning to an undeclared name throws, so use globalThis for intentional globals; eval and new Function are unavailable. Variables, functions, and imported modules remain in memory for this Agent across calls. Each call runs one program in its own top-level scope. Its top-level let, const, var, class, and function declarations, and the names it received from earlier programs, are copied into the top-level scope of later programs: later programs receive copies of these variables, not references to them, so an object they hold is still shared. In one program, either use a copied name or declare it again; do not declare a name and also use its copied value. Assigning to a copied name, even one declared with const, changes only this program's copy, which later programs receive. Do not declare var inside blocks; a block-level var changes which value later programs copy. Functions and still-running code from earlier programs keep the values they captured, and assignments they make later are not copied; keep shared mutable state in objects. If a program fails before a declaration of an existing name finishes, later programs keep that name's earlier value. Use await import(...) for modules; require and module are unavailable. Relative import specifiers resolve from the working directory of this environment's first program, while process.cwd() and relative file paths follow each program's working directory. Direct filesystem access follows the environment's launch-time sandbox policy; process.env starts empty. Timeout and cancellation results say whether retained variables were preserved or cleared. Restart, sandbox changes, or process failure clears them. Recreate missing variables and resources; conversation history does not restore state. Earlier mutations and tool effects are not rolled back. Approved sandbox escalations use a fresh environment and discard its variables afterward. Await tools and cleanup before the program ends; unfinished tools reject. After completion, timeout, or cancellation, new tool calls are rejected and captured output is discarded; background work may still change state. Await child-process completion before the program ends; raw output belongs to the active evaluation. Each program starts in the Session's current directory. Running programs keep their initial directory. A sandbox escalation approves this complete program for one execution only. Nested tools retain their own policies and approvals. Programs are never replayed automatically.
````

参数 Schema（baseline.md §1.4）全部属于使用方法，原样保留：

| 参数 | 类型 / 必填 | 模型看到的说明 | 归属 |
|---|---|---|---|
| `code` | `string`，必填 | The TypeScript program to execute, following this tool's execution instructions. | CUA `PtcToolRegistry` 覆盖的代码参数说明 |
| `description` | `string`，必填 | Clear, concise description of what this program does in active voice, 5-10 words (shown in the UI). Examples: "Count TODO markers across packages"; "Read failing test and its fixture"; "Rename config key in every cordis.yml". | 通用 PTC |
| `timeoutMs` | `number`，可选 | Positive elapsed-time budget in milliseconds, including nested tool and approval waits. Default 120000; capped at 600000. Zero does not disable the deadline. | 通用 PTC runtime 控制 |
| `sandbox_permissions` | `string`，可选，枚举 `workspace-write` / `danger-full-access` | Wider sandbox mode for this complete program execution; requires justification and approval. | 通用 PTC 沙箱控制 |
| `justification` | `string`，可选 | Reason this complete program needs wider access, shown to the user for approval. Use the language of the user’s current request. | 通用 PTC 沙箱控制 |

`required` 只有 `code` 与 `description`。

### 块 B：系统提示词段 `computer-use:dsh-cua`

替换 baseline.md §2.2（Windows、`systemInput=true` 版本）。

````text
Windows: accessibility tree operations are available only at window level. Simulated mouse and keyboard input are available at window level. Supported modifiers: ctrl, alt, shift, win. control is an alias for ctrl.

Use cua to observe and operate native applications. cua.getCapabilities() reports which APIs are available on the current platform; its reported capabilities take precedence over the availability statements in these instructions. All methods are async. Actions report dispatch evidence, not verified completion. cua.getApp requests user consent.

What an action does to the desktop: accessibility-tree operations and window-directed input sent without useSystemInput run in the background without restoring a window, taking focus, or using the system mouse or keyboard. Exceptions observed on Windows: setValue and performAction bring the target window to the foreground, and typeText delivers text to the target window without changing the foreground window. app.show() and window.show() restore a minimized window in the background without taking focus; other windows may still cover it. app.activate() brings an application to the foreground, taking focus from the current window; this does not prompt for approval. An action with useSystemInput: true uses the system mouse or keyboard and can interrupt the user's own input.

useSystemInput: true is an option of mouseMove, toggleMouse, click, drag, pressKey and sendKeyEvent, available only when cua.getCapabilities() reports systemInput: true. Omitting the option or passing false uses the provider default. When approval is enabled, the first explicit system input requests permission; otherwise it executes immediately. Approval or refusal lasts until this session closes or DSH restarts. Approval does not change later calls: pass true on each system operation. Subagents cannot request system input.

Call inspect(...values) to display selected text, images and observation results.

Signatures show resolved return values after await. ActionResult = { dispatched: boolean, foregroundChanged?: boolean | null }; foregroundChanged is omitted when not sampled and null when the sample is unavailable. JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }; numbers must be finite. App is the application object with readonly app.appHandle: string (opaque) and the methods listed below for app level. Window is the window object with readonly window.windowId: string and the methods listed below for window level. Window IDs are opaque provider-issued strings; preserve them verbatim.

CuaAppInfo = { id: string, displayName: string, identity: string | null, isRunning: boolean, pid?: number }. Pass id unchanged to cua.getApp. For entries sharing the same id, pass identity unchanged or String(pid), when available, to select the intended entry. Windows application IDs are opaque selectors. Copy the returned id unchanged; do not construct an ID from an application name or executable. An executable hosting multiple applications requires a specific returned id. Windows records have identity: null.

Supported modifier names depend on the platform and the operation; see the platform guidance.

## Setup and discovery
- cua.getCapabilities() -> { platform: string, permissions: { accessibility: boolean, screenRecording: boolean }, appLevelAccessibility: boolean, systemInput: boolean, keyboard: ('app' | 'window')[], sessionLocked: boolean | null, methods: string[], coordinateSpace: 'screenshot-pixels', browser: false } — reports permissions, sessionLocked, methods, and keyboard scopes without requesting permissions. sessionLocked is true when the desktop session is locked and null when the lock state is unknown; systemInput is true when useSystemInput can be requested.
- cua.listApps() -> CuaAppInfo[] — list running applications exposed by the provider. Windows aggregates applications from eligible visible top-level windows in the current Windows session.
- cua.findApps(query: string | null) -> CuaAppInfo[] — query is a partial-match search string for discoverable applications, including stopped apps. Discovery does not launch applications. Pass an empty string or null to list all discoverable apps without a match-count limit. Excessive matches for a nonempty query reject instead of truncating. Whitespace-only queries reject; strings are not trimmed. Response-size and operation-time limits still apply. Windows searches installed applications listed in StartApps; this list may be incomplete. An absolute .exe path can also be queried directly.
- cua.getState() -> { apps: CuaAppInfo[], browsers: [] } — return the running application list from listApps(), together with an empty browser list.
- cua.getApp(selector: string) -> App — select an application by a returned id or non-null identity, or by an exact name, bundle ID or absolute path where supported, and return without reading the accessibility tree or activating a window. If the application isn't running, launch() is implicitly called to start it in the background. Pass an exact id from listApps or findApps, or an existing absolute .exe path. After consent, applications with isRunning: false are launched. Application windows may take a few seconds to appear after launch and may belong to a different application ID. Refresh getWindows after a short wait; use listApps or findApps to locate and select the owning application when needed, then choose its window.
- app.getWindows() -> { windowId: string, appName: string, title: string, bounds: { x: number, y: number, width: number, height: number }, isOnScreen: boolean, onCurrentSpace: boolean | null }[] — enumerate windows with global native bounds; null onCurrentSpace means unknown Space membership.
- app.getWindow(windowId: string) -> Window — select a window by an ID from getWindows without reading the accessibility tree. Use IDs from the intended app; window validation follows platform rules.
- app.launch() -> ActionResult — start a new application instance. To work with the app selected by cua.getApp(), use the returned App directly, for example with app.getWindows(). A single-instance application may only activate its existing instance. The launched instance may be associated with a different application ID.
- app.activate() -> ActionResult — request explicit foreground activation; the application takes focus from the current window.
- app.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } — show an application window. Use the returned windowId to select it.
- window.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } — show the specified window.

## Accessibility tree
Available at app or window level depending on the platform.

Element ids come from an explicit getAccessibilityTree read; selecting an application or window and taking a screenshot do not read or replace the current accessibility snapshot. Element ids are opaque strings from the latest successful tree; the object facade keeps one current snapshot per app across its repeated app and window objects, a new read replaces it, and a failed read invalidates the previous one. Repeated strings can appear for different elements, and element operations do not fall back to pointer input or typing.
- getAccessibilityTree(options?: { includeMenus?: boolean, details?: boolean, showDiff?: boolean, maxElements?: number, maxDepth?: number }) -> string — Set the node count or depth for one read. Windows accepts maxElements from 1 to 10000 and maxDepth from 1 to 100. Omitted limits use the provider settings; maxDepth=1 includes only the window root. If the tree is truncated, select a narrower window or increase the relevant limit. includeMenus expands menu contents; details adds bounds and action names; showDiff shows what changed. Element IDs are UI Automation RuntimeIds formatted as slash-separated integer strings, such as "12/345/6". Pass the complete string unchanged as elementId. Each element lists all its supported patterns, not action names. Disabled is an observed state, not a prohibition on attempting an operation.
- listActions(elementId: string) -> string[] — list the actions an element advertises. Actions use case-sensitive Pattern.Action names, such as "Invoke.Invoke", "Toggle.Toggle", and "ExpandCollapse.Expand". Each pattern has a known set of native UI Automation operations. One pattern can expose multiple actions. Use a known operation of an advertised pattern directly; call listActions when you need to confirm the exposed operations. Query methods are not exposed through performAction.
- getActionSchema(action: string) -> JSON Schema — query the parameter schema for an action.
- invoke(elementId: string) -> ActionResult — invoke the element's default action; dispatched is false when it has none. The provider chooses default action for well-known patterns. invoke usually does not require activating the app and never moves the pointer. A failed operation is not retried through another pattern or simulated input.
- performAction(elementId: string, action: string, argument?: JsonValue) -> ActionResult — perform an observed action with an optional direct JSON argument. Use the exact Pattern.Action name. Omit argument or pass null for a parameter-free operation. Pass a single parameter as its direct JSON value; pass multiple parameters as an object using their native names. Enum values use their exact names as strings. Examples: await win.performAction(id, "Value.SetValue", "hello"); await win.performAction(id, "Window.SetWindowVisualState", "Normal"); await win.performAction(id, "Transform.Resize", { width: 800, height: 600 }). On Windows, performAction brings the target window to the foreground; invoke performs the element's default action without doing so.
- setValue(elementId: string, value: JsonValue) -> ActionResult — write a control value. On Windows, setValue brings the target window to the foreground.
- selectText(elementId: string, text: string, options?: { prefix?: string, suffix?: string, selectionType?: 'text' | 'cursor_before' | 'cursor_after' }) -> ActionResult — select one literal occurrence or place the cursor beside it, using adjacent context to disambiguate.

## Screenshots
Use an explicit window for screenshots.
- getScreenshot() -> Image — capture the selected window as a stored image with readonly attachmentId, path, width, and height. Pass selected screenshots to inspect(...values) to display them; read the window ID from window.windowId.

## Simulated mouse
Use an explicit window for pointer input. Coordinate input, including relative coordinates, requires a successful getAccessibilityTree observation covering that window or its screenshot; absolute pixel coordinates require a returned screenshot.
- mouseMove(target: string | [number, number], options?: { relative?: boolean, useSystemInput?: boolean }) -> { dispatched: boolean, foregroundChanged?: boolean | null, hoverRoute: 'accessibility' | 'system-pointer' | 'window-message', systemPointerMoved: boolean } — request a mouse move to the target without pressing a button; hoverRoute and systemPointerMoved report the route used and whether the system pointer moved. There is no automatic pointer restoration.
- toggleMouse(mouseButton: 'left' | 'right' | 'middle', direction: 'down' | 'up', options?: { useSystemInput?: boolean }) -> ActionResult — press or release the specified mouse button at the current pointer position without moving it. No coordinates are accepted. Send 'up' to release a held button immediately.
- click(target: string | [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', clickCount?: 1 | 2, modifiers?: Modifier[], holdMs?: number, relative?: boolean, useSystemInput?: boolean }) -> ActionResult — click an element id or point, or perform a left-button double-click; holdMs controls the press duration of each press.
- scroll(options: { x: number, y: number, deltaLinesX: number, deltaLinesY: number, relative?: boolean }) -> ActionResult — scroll at a point; deltas are integers from -10 to 10 with at least one nonzero, and positive values reveal content above or left. On Windows, scroll needs the target window in the foreground and otherwise returns FOREGROUND_REQUIRED.
- drag(from: [number, number], to: [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', modifiers?: Modifier[], relative?: boolean, useSystemInput?: boolean }) -> ActionResult — drag between two points of one window.

A string target is an element id; coordinate targets are [x, y] and are pixels in the latest returned screenshot by default. With relative: true they are integer thousandths of the window width and height from 0 to 999, based on the current accessibility observation or screenshot. Left clicks support one or two presses; right and middle clicks support one.

## Simulated keyboard
Available at app or window level depending on the platform.
- typeText(text: string) -> ActionResult — Type literal text at the app's current focus. Sends text one UTF-16 code unit at a time; surrogate pairs and multi-code-point characters or sequences may not be supported, and target programs may not respond to line breaks or other control characters. On Windows, the text reaches the target window's focused input even when another window is in the foreground.
- paste(text: string, options?: { format?: 'text' | 'html' }) -> ActionResult — Write text or HTML to the system clipboard, overwriting the existing contents without restoring them, and send Ctrl+V to the target window as the paste convention.
- pressKey(key: string, modifiers?: Modifier[], options?: { useSystemInput?: boolean }) -> ActionResult — press and release one complete keystroke. For example pressKey('Tab', ['shift']) or pressKey('+'). Key names are platform-defined strings. Pass key and modifiers separately; do not pack them into a chord string.
- sendKeyEvent(key: string, direction: 'down' | 'up', options?: { useSystemInput?: boolean }) -> ActionResult — send one key-down or key-up event; key accepts a single key name, including a modifier.

## Input mechanics on Windows
Windows posts background keyboard and mouse input via PostMessage. Known limits:
- Simulated keyboard does not support UWP applications because AttachThreadInput is unavailable.
- Modifier and multi-key combinations can be unreliable because of PostMessage limits.
- Simulated mouse does not support UI frameworks with EnableMouseInPointer enabled, including UWP, WPF, and WinUI; Chromium-based applications are known to work.
With useSystemInput: true, Windows posts system input via SendInput. Known limits:
- Input may not be received when the user changes focus mid-operation.
- Raw-input enabled games do not process SendInput.

Held input: explicit downs from sendKeyEvent and toggleMouse remain held across programs and turns until an explicit up releases them through the same target: call sendKeyEvent or toggleMouse on the same target with direction 'up' and the same input options as the down. pressKey, typeText, click, and complete drag release their own inputs within the operation. After a successful run_code or cua_run_code, a system reminder lists any remaining keys and mouse buttons, their targets and input modes; no reminder is added when none remain. Program failure, a received cancellation, connection closure, and disposal release owned inputs together in reverse dispatch order. After a DSH stop, the next CUA operation waits for any pending cleanup. A client pause between completed MCP calls is not observable by the server, so held input can remain pressed.

click, drag, and pressKey are convenience operations; sendKeyEvent, mouseMove, and toggleMouse are primitive operations. Complex action combinations are written as sequences of primitive operations supported by the current platform.

Quiet interval: before dispatch, Windows checks for a quiet interval. If input is recent, it checks again at the interval shown below and once at the deadline.
- show() does not wait for an input gap.
- activate() requires 1000 ms without keyboard input and waits up to 4000 ms.
- A Windows typeText(), paste() or scroll() call requires 1 ms without desktop input and waits up to 1000 ms.
- An action using useSystemInput: true requires 1 ms without desktop input and waits up to 1000 ms. Explicit releases skip this check.
Application launch uses the activate() policy because Windows may bring the application to the foreground.

## Result states and error codes
- USER_ACTIVE: the helper exhausted the wait budget and the action was not dispatched.
- FOREGROUND_REQUIRED: the input needs the target window in the foreground; app.activate() brings an application to the foreground.
- WINDOW_OBSCURED: another window or system interface covers the target point; the error names an alternative.
- WINDOW_CHANGED, STALE_SNAPSHOT, SCREENSHOT_REQUIRED: the observation the input relied on is no longer current; a fresh observation or capture is required before any retry.
- SESSION_LOCKED, or sessionLocked: true from cua.getCapabilities(): the desktop session is locked.

## Runtime notices
- After a window is read or acted on, a notice identifies the first subsequent interaction with it by another agent or external input during its watch interval; an earlier observation of that window may be outdated.
- After a session resume, a host reset, a runtime state loss, or the exit of the private CUA program process, a notice reports a fresh persistent PTC environment for cua_run_code: variables and object handles from earlier programs no longer exist and must be recreated before use.

Accessibility tree defaults: maxElements=2000, maxDepth=25.

Maximum click holdMs: 5000 ms.
````

## 3. 删除清单

### 3.1 从工具声明和系统提示词段中删掉或改写的内容

| 来源 | 删除的内容 | 类别 | 处理 |
|---|---|---|---|
| §1.3 工具描述 | `Request wider access only after evidence of a denial.` | 流程 | 删除 |
| §1.3 工具描述 | `Earlier effects may already have completed: inspect them before explicitly retrying.` | 流程 | 删除（“不回滚”的事实已在上一句） |
| §2.2 | `Always use cua.getCapabilities() to confirm whether a specific API is available…` | 流程 | 改写为一句能力查询说明 |
| §2.2 | `If sessionLocked is true or an operation reports SESSION_LOCKED, stop UI actions and ask the user to unlock…; null or unknown means verify a usable unlocked desktop session first.` | 流程 | 只保留 `SESSION_LOCKED` 与 `sessionLocked` 的含义 |
| §2.2 | `if access is denied or revoked, stop using that application until the user explicitly permits another request, and never bypass a refusal or switch tools to avoid it.` | 约束 | 删除（`cua.getApp requests user consent` 保留） |
| §2.2 | `Never replay uncertain input without a fresh observation.` | 约束 | 删除 |
| §2.2 | 四级干扰的定义段（Level 1–4） | 流程框架 | 删除；各动作的副作用改写进 “What an action does to the desktop” |
| §2.2 | `Use the least disruptive action… Start in the background… prefer invoke(id) over click(id) or a coordinate click… If a minimized window must be visible, use window.show()… and check its state. Use app.activate() only when the operation needs the foreground (level 2); explain the focus change first.` | 流程、约束 | 删除；`invoke` 不激活、不移动指针的事实并入 `invoke` 条目 |
| §2.2 | `System keyboard or mouse input is the most disruptive option (level 1). Pass useSystemInput: true only when less disruptive actions cannot complete the task.` | 约束 | 删除 |
| §2.2 | `If the user dismisses the request, ask again only if they request it.` 与 `Wait for an outstanding request to finish.` | 流程 | 删除 |
| §2.2 | `Read getAccessibilityTree explicitly before using element ids.` | 流程 | 改写为机制说明（元素 id 只来自显式读取） |
| §2.2 | `so do not reuse an old id blindly` | 约束 | 删除（快照替换的机制保留） |
| §2.2 | `On FOREGROUND_REQUIRED, check whether an accessibility action can complete the task in the background. If foreground input is necessary, explain why, call app.activate() and observe again.` | 流程 | 只保留错误码含义 |
| §2.2 | `do not repeat the same input, and follow an alternative that the error names` | 流程 | 只保留错误码含义 |
| §2.2 | `Read fresh state after actions, and treat WINDOW_CHANGED, STALE_SNAPSHOT, and SCREENSHOT_REQUIRED as requiring…` | 流程 | 只保留错误码含义 |
| §2.2 | `Continue with background work if possible, or wait for the user before retrying.` | 流程 | 删除（`USER_ACTIVE` 的含义保留） |
| §2.2 | `Check the window before using an earlier observation.` | 流程 | 改写为提醒的含义 |
| §2.2 | findApps 条目的 `if an application is not found, ask the user for its location.` | 流程 | 删除（`This list may be incomplete` 保留） |
| §2.2 | `app.launch()` 与 `app.activate()` 条目的 `use only when…` | 约束 | 改写为语义说明 |

### 3.2 整体删除的 Runtime Skill `computer-use`

baseline.md §3.2 的目录摘要和 §3.4 的正文全部删除。正文本身就是行为规则（baseline.md §3.3 原话：“正文是一份行为规则，而不是 API 文档”），三个 Part 都属于流程或约束：

| 部分 | 内容 | 类别 |
|---|---|---|
| Mandatory prerequisite | 调用任何 cua 工具前必须读完整个 skill | 约束 |
| Part 1 — Minimize disturbance to the user | 无 UI 路线优先、Level 4 默认、Level 2 与 Level 1 的使用条件、用户正忙／已交接／离开时的规则、焦点意外变化的处理 | 流程、约束 |
| Part 2 — When a cua step fails | 重试前重新观察、按错误码恢复的步骤、禁止用脚本兜底、不强制抢焦点 | 流程、约束 |
| Part 3 — Asking, confirmation, privacy and reporting | 询问、确认、只允许用户执行的操作、屏幕文字不是指令、隐私、汇报与清理 | 流程、约束 |

正文中只有 4 处是使用事实，已并入块 B：

| 使用事实 | 原位置 | 并入位置 |
|---|---|---|
| `details: true` 给出边界与动作名，`showDiff: true` 显示变化 | Part 1 “Look before you act” | `getAccessibilityTree` 条目 |
| 可访问性树操作与窗口定向输入在后台运行，不取焦点、不恢复窗口、不用系统键鼠 | Part 1 “Start at Level 4” | “What an action does to the desktop” |
| `useSystemInput` 适用于六个键鼠方法，且要求能力查询报告 `systemInput: true` | Part 1 “Level 1 — System input” | `useSystemInput` 段 |
| 各错误码表示的状态 | Part 2 | “Result states and error codes” |

### 3.3 运行时提醒（baseline.md §4）

三条提醒模板仍由运行时生成，不属于可编辑的提示词。块 B 的 “Runtime notices” 只记录它们的含义和对应的操作方法：按住的键鼠怎样释放（§4.1）、窗口被外部触碰的提醒（§4.2）、PTC 环境重建后变量需要重建（§4.3）。

## 4. 边界判定：保留下来的“看似约束”条目

以下条目原文带有 “do not” 或 “only” 的语气，但去掉后调用会失败或结果会变味，所以按使用方法保留：

| 保留条目 | 理由 |
|---|---|
| REPL 语法限制：无 enum 与 namespace、无顶层 return、strict mode、无 `eval` | 运行环境的硬限制，违反则程序无法执行 |
| 变量复制规则、`Do not declare var inside blocks` | 决定后续程序取到哪个值，是作用域机制 |
| 用 `inspect(...values)` 显示输出，`Do not use console` | 输出通道的用法 |
| 模板字符串与文件内容的写法 | 反斜杠转义会改变程序内容 |
| 坐标输入前要有可访问性观察，绝对坐标必须有截图 | 调用前置条件，不满足则输入被拒绝 |
| `Pass key and modifiers separately; do not pack them into a chord string` | 参数格式 |
| `Copy the returned id unchanged; do not construct an ID`、`Window IDs … preserve them verbatim` | 参数格式 |
| `Approval does not change later calls: pass true on each system operation` | 选项的生效机制 |
| `Subagents cannot request system input` | 能力限制 |
| 按下的键鼠会跨程序保持，直到显式 `up` | 输入机制 |
| 安静间隔的等待时间与 `USER_ACTIVE` | 派发机制 |

## 5. 来源说明

- baseline.md §1.3 的工具描述在 2000 字符处截断。块 A 的完整文本按已安装的 DSH `0.3.0-rc.4` 源码补齐：`dsh-ptc-runtime-node/src/execution.ts` 的 `scopedReplMode`，以及 `dsh-tool-registry-ptc/src/ptc.ts:129` 与 `ptc.ts:890-891`。截断点之前的内容与 baseline.md 逐字一致。
- 块 B 依据 baseline.md §2.2，即 Windows、`systemInput=true` 的版本。`useSystemInput` 相关的行只在 `cua.getCapabilities()` 报告 `systemInput: true` 时成立；该设置为关闭时，原文本身也不含这些行（baseline.md §2.3）。
- 块 B 的安静间隔数值来自 provider 配置，配置变化时需要同步修改（baseline.md §2.3）。`activate` 的 1000/4000 ms 是默认值。`useSystemInput` 的安静时长在 profile `web` 的 `cordis.patch.yml` 里通过 `inputGap.useSystemInput.quietForMs` 配置为 1 ms，所以正文写 1 ms；原文记录的默认值是 500 ms。该配置的最小值是 1，不能设为 0。末尾的默认值（`maxElements=2000`、`maxDepth=25`、`holdMs` 5000 ms）也来自 provider 配置。
- 块 B 新增了三条原文没有写到的事实，依据是 [field-test.md](field-test.md) 在 Windows 上对 Edge、Chrome 和 Windows Terminal 的实测：`setValue` 和 `performAction` 会把目标窗口带到前台；`typeText` 把文字送进目标窗口的输入焦点处，不改变前台窗口；`scroll` 需要目标窗口在前台。前两条同时写在 “What an action does to the desktop” 和对应方法的条目里，第三条写在 `scroll` 的条目里。
- 块 B 有两处数值与 baseline.md 不同：安静间隔里 `typeText()`、`paste()`、`scroll()` 和 `useSystemInput: true` 的安静时长，原文是 500 ms，这里写 1 ms。原因是当前配置把这个值设成了 1，依据见 [field-test.md](field-test.md) 第 2.3 节。恢复默认配置时，这两处要改回 500 ms。
- 原文 “What an action does to the desktop” 说可访问性树操作在后台运行、不取焦点。这与 `setValue` 和 `performAction` 的实测结果不一致。按 [docs/method.md](../../docs/method.md) 的规定，原文的事实保留，在其后用一句话写明例外。

## 6. 大小对照

单位：字符。原文大小取自 baseline.md 的记录，重写后的大小是块 A、块 B 正文的实测值。

| 内容 | 原记录 | 重写后 |
|---|---:|---:|
| `cua_run_code` 工具描述 | 3576 | 3440 |
| 系统提示词段 `computer-use:dsh-cua` | 17701 | 17783 |
| Skill 目录摘要与正文 | 332 + 18076 | 已删除 |
| 合计 | 39685 | 21224 |

合计减少约 46%。系统提示词段比原文多出约 82 个字符：删掉的流程与约束，少于并入和新增的使用事实（动作副作用、错误码含义、运行时提醒的含义，以及第 5 节列出的三条实测事实）；减少主要来自整体删除的 Skill。

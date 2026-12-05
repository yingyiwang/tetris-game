# [REQ-0029] 俄罗斯方块：补充可玩入口页 index.html · prd.md

## 背景与目标
REQ-0028 已交付俄罗斯方块核心逻辑（src/main.js 导出 startGame({canvas,info,target,random,setTimer,clearTimer})），仓库根目录缺少 index.html，导致浏览器访问 / 返回 404，无法游玩。  
目标：新增根目录 index.html 作为游戏入口，提供主画布（300x600）、右侧信息区（显示分数/行数/等级/状态）和下一块预览画布（120x120），通过 module 加载核心逻辑并调用 startGame，支持键盘操作；恢复浏览器按键测试并补充 index.html 结构测试；确保部署后页面可玩、/healthz 可用、全部测试通过。

## 范围（做 / 不做）
**做**：
- 新增根目录 index.html（包含主 canvas 300x600、右侧信息区、预览 canvas 120x120、module 加载 src/main.js 并调用 startGame）。
- 改动 src/ 和 tests/（如需调整核心逻辑或测试）。
- 恢复先行测试中跳过的浏览器按键测试。
- 补充 index.html 结构测试（检查必需元素 id、module 引用 src/main.js）。

**不做**：
- 改动 server.js 或 deploy/*、.github/workflows/* 等禁止路径。
- 新增多人游戏、排行榜、持久化服务等超出俄罗斯方块核心功能。
- 改动核心游戏规则（遵循项目领域模型，如 7-bag 随机、无墙踢、特定键绑定等）。

## 用户故事
- 作为浏览器玩家，我访问仓库根目录 / ，看到游戏界面（主 canvas #gameCanvas 300x600 显示棋盘/当前方块，右侧 #gameInfo 显示 Score: 0 / Lines: 0 / Level: 1 / Playing，#nextCanvas 120x120 显示下一个方块），通过键盘（←→左右移动、↓软降、空格硬降、↑/X顺时针旋转、P暂停/恢复、R重启）操作游戏（移动/软降/硬降/旋转/暂停），游戏遵循领域模型规则（如生成位置、重叠结束、行消除计分、等级加速等）。
- 作为运维，我访问 /healthz 确认服务健康。
- 作为开发者，我运行 node --test 验证核心逻辑、浏览器按键行为及 index.html 结构正确。

## 字段与接口契约（表格）
| 名称 | 类型 | 必填 | 描述 | 取值范围/约束 | 备注 |
|------|------|------|------|---------------|------|
| startGame | Function | 是 | 核心游戏启动函数，传入 DOM 元素及工具函数，内部处理渲染、键盘监听（←→左右移动、↓软降、空格硬降、↑/X顺时针旋转、P暂停/恢复、R重启）、游戏逻辑（7-bag随机、碰撞检测、消除计分、等级加速等） | 参数对象：{canvas: CanvasElement (#gameCanvas 300x600主画布), info: HTMLElement (#gameInfo 信息显示，更新格式 Score: X / Lines: Y / Level: Z / 状态如Playing/Paused/Game Over), target: CanvasElement (#nextCanvas 120x120预览), random: Function (Math.random 返回[0,1)浮点), setTimer: Function (setInterval), clearTimer: Function (clearInterval)} | src/main.js 导出，遵循领域模型规则 |
| index.html 结构 | HTML | 是 | 根目录入口页，包含主canvas、信息区、预览canvas、module script | canvas id=gameCanvas width=300 height=600；预览 id=nextCanvas width=120 height=120；info id=gameInfo；script type="module" src="./src/main.js"；必需元素 id（#gameCanvas、#nextCanvas、#gameInfo） | 键盘监听由 startGame 内部绑定到 document/window |
| /healthz | HTTP GET | 是 | 健康检查接口 | 返回 200 JSON，含 version 字段 | server.js 已支持，无需改动 |

## 验收标准（Given/When/Then，至少 4 条，覆盖正常、异常、边界；每条以「AC-n：」编号开头，后续测试将按编号逐条对应）
AC-1：Given 部署后访问 https://aisdlc-tetris-game.eastasia.cloudapp.azure.com/，When 页面加载，Then 返回 200，主 canvas #gameCanvas 渲染棋盘（10列x20行），#gameInfo 显示初始信息（Score: 0 / Lines: 0 / Level: 1 / Playing），#nextCanvas 显示下一个方块，键盘 ←→ 正常左右移动当前方块无碰撞。
AC-2：Given 游戏运行中，When 累计消除 10 行，Then 等级升至 2，下落间隔缩短至 900ms，分数按规则累加（1行100、2行300等），#gameInfo 实时更新格式 Score: X / Lines: Y / Level: Z / Playing；When 按 P，Then #gameInfo 显示 Score: X / Lines: Y / Level: Z / Paused，自动下落冻结，忽略移动输入。
AC-3：Given 新方块生成位置与已锁定块重叠，When 调用 startGame 后游戏启动，Then 立即游戏结束，#gameInfo 显示 Score: X / Lines: Y / Level: Z / Game Over，按 R 重启后棋盘清空、状态重置为 Score: 0 / Lines: 0 / Level: 1 / Playing。
AC-4：Given 运行 node --test，When 执行全部测试，Then 100% 通过，包括恢复的浏览器按键测试（去掉 tests/ 下所有涉及 keydown 的浏览器模拟测试 skip，验证键输入触发对应操作，如空格硬降立即锁定）和补充的 index.html 结构测试（页面存在 #gameCanvas、#nextCanvas、#gameInfo，且有 <script type="module" src="src/main.js">）。
AC-5：Given 按 ↑ 旋转当前方块，When 旋转后碰撞墙/底/锁定块，Then 保持原朝向不移动；边界：I 块垂直生成于列 3-6（floor((10-4)/2)=3）。
AC-6：Given 访问 /healthz，Then 返回 200 JSON 含 version "1.0.0"。

## 非功能要求（安全、性能、兼容）
- **安全**：纯前端静态页，无用户输入持久化、无凭据，禁止硬编码敏感信息；遵循宪法无 TLS 校验关闭。
- **性能**：小游戏，棋盘 20x10，帧率流畅（下落间隔 max(100,1000-(level-1)*100)ms），支持单用户并发；改动 ≤15 文件、业务代码新增 ≤400 行，配套测试。
- **兼容**：现代浏览器（支持 Canvas 2D、ES Module、键盘事件）；node --test 可运行测试；部署监听 8080，静态托管根目录文件。

## 待澄清
无

### 本版修订说明
- Q-1 采纳：字段与接口契约、用户故事、AC-1/AC-3/AC-4 中指定 id 为 gameCanvas、gameInfo、nextCanvas。
- Q-2 采纳：AC-4 更新结构测试检查列表为 #gameCanvas、#nextCanvas、#gameInfo 及 script src="src/main.js"。
- Q-3 采纳：AC-4 更新浏览器按键测试为 tests/ 下所有涉及 keydown 的，去掉 skip 执行。
- Q-4 采纳：用户故事、字段与接口契约、AC-1/AC-2/AC-3 更新信息区为单一 #gameInfo，格式 Score: X / Lines: Y / Level: Z / 状态（Playing/Paused/Game Over），初始 0/0/1/Playing。
- Q-5 采纳：用户故事、AC-1 等更新键盘为领域模型完整绑定（←→↓空格↑/X P R），核心覆盖无需额外。
- Q-6 采纳：AC-6 指定 version "1.0.0"，无需改动。
- 另点采纳：字段与接口契约指定 random=Math.random [0,1)；初始值已融入 AC-1/AC-3。

---
冻结 V2 · hash b4a2d3394b09 · alexawang · 2026-12-05 04:20:09

| 会签角色 | 签署人 | 结论 | 意见 | 时间 |
|---|---|---|---|---|
| 产品负责人 | alexawang | 同意 | 同意 | 2026-12-05 04:25:58 |
| 研发负责人 | alexawang | 同意 | 同意 | 2026-12-05 04:25:58 |

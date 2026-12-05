# REQ-0029 · plan.md

## 1. 改动范围

| 文件 | 改动 | 原因 |
|---|---|---|
| `index.html` | 新增游戏入口页，包含 `300×600` 主画布 `#gameCanvas`、信息区 `#gameInfo`、`120×120` 预览画布 `#nextCanvas`，并以 `type="module"` 加载 `src/main.js`。 | 使访问 `/` 能加载游戏界面，并满足页面结构契约。 |
| `src/main.js` | 保留 `startGame` 导出；在页面元素存在时，将主画布、信息区、预览画布及随机数和定时器函数传给 `startGame`，完成页面启动。 | 让入口页加载模块后实际启动游戏，同时保留核心逻辑的可测试调用方式。 |
| `tests/game-implementation.test.js` | 补充入口 HTML 结构检查；恢复文件中涉及 `keydown` 的浏览器模拟测试，不再跳过；必要时补充页面启动和键盘操作测试。 | 覆盖入口结构及浏览器按键行为，满足 AC-4。 |
| `tests/game.test.js` | 补充或完善与生成位置、碰撞、旋转拒绝、暂停、重启、消行计分及等级间隔相关的核心逻辑测试。 | 对照冻结的领域规则验证核心行为，并为 `src/main.js` 的改动配套测试。 |

本次计划控制在 15 个文件以内，业务代码新增不超过 400 行。若改动业务代码，须有对应测试覆盖。

## 2. 接口与数据设计

- **页面入口**：根目录 `index.html` 提供以下契约元素：
  - `#gameCanvas`：`canvas`，宽 300、高 600。
  - `#gameInfo`：显示 `Score: X / Lines: Y / Level: Z / 状态`，初始状态为 `Score: 0 / Lines: 0 / Level: 1 / Playing`。
  - `#nextCanvas`：`canvas`，宽 120、高 120，用于显示下一个方块。
  - 模块脚本以 `type="module"` 加载 `src/main.js`。脚本引用应满足结构验收中的 `src="src/main.js"`。
- **游戏启动**：页面启动时由 `src/main.js` 调用 `startGame({canvas, info, target, random, setTimer, clearTimer})`，DOM 元素分别对应 `#gameCanvas`、`#gameInfo`、`#nextCanvas`；随机数及定时器函数使用字段契约所述接口。
- **键盘操作**：沿用核心游戏模块的键盘绑定：←/→移动、↓软降、空格硬降、↑/X顺时针旋转、P暂停或恢复、R重启。不得改变领域模型定义的碰撞、计分、7-bag 随机、等级和下落间隔规则。
- **健康检查**：`GET /healthz` 返回 HTTP 200 JSON，包含 `version: "1.0.0"`。先核验现有实现；若契约不符，才在允许范围内作最小必要修正。

## 3. 实现步骤

1. 检查现有 `src/main.js`、渲染模块和测试中的启动方式、DOM 模拟方式及被跳过的 `keydown` 测试，确认如何复用现有能力；不预设需要改动核心规则。
2. 新增 `index.html`，实现所需画布、信息区及模块脚本引用；保持页面资源和逻辑仅服务于单人俄罗斯方块。
3. 在 `src/main.js` 接入页面元素并调用 `startGame`。保留现有模块导出和工具函数注入契约，避免影响已有测试调用方式。
4. 恢复 `tests/` 中所有涉及 `keydown` 的浏览器模拟测试，移除其 `skip`；补充页面结构断言，并验证键盘操作在模拟环境中触发对应行为。
5. 对照领域规则验证边界行为：I 块垂直生成列 3–6；旋转碰撞时保持原朝向且不墙踢；新方块生成重叠则结束；暂停时冻结自动下落并忽略移动输入；重启重置棋盘及状态。
6. 通过测试核验 `/healthz` 返回 200 JSON（AC-6）；`server.js` 属禁止路径，本需求不修改，若根路径静态入口不满足交运维处理。
7. 运行 `node --test`，确保测试通过且没有通过跳过测试来规避验收；检查变更文件数、业务新增行数及禁止改动路径。

## 4. 测试计划

下列函数名为计划新增或恢复的测试函数名；若仓库已有等价函数，应保留其现有名称并实现对应覆盖。依赖部署或集成环境的验收用例在此标记为 `skip`，并列入第 9 节非自动化验收。所有涉及 `keydown` 的浏览器模拟测试必须执行，不得跳过。

| 测试函数名 | 测试文件 | 覆盖验收标准 |
|---|---|---|
| `testIndexHtmlProvidesRequiredGameElements` | `tests/game-implementation.test.js` | AC-4：页面包含 `#gameCanvas`、`#nextCanvas`、`#gameInfo`，画布尺寸符合契约。 |
| `testIndexHtmlLoadsMainModule` | `tests/game-implementation.test.js` | AC-4：页面含 `type="module"` 且 `src="src/main.js"` 的脚本引用。 |
| `testKeyboardControlsMoveDropRotatePauseAndRestart` | `tests/game-implementation.test.js` | AC-4：恢复 `keydown` 模拟测试；检查方向移动、软降、旋转、暂停/恢复及重启输入触发对应行为。 |
| `testHardDropLocksImmediately` | `tests/game-implementation.test.js` | AC-4：空格硬降落到底部后立即锁定。 |
| `testLineClearScoringAndLevelProgression` | `tests/game.test.js` | AC-2：消行分数按规则累加，累计 10 行后等级升至 2。 |
| `testLevelTwoDropIntervalIs900Milliseconds` | `tests/game.test.js` | AC-2：等级 2 的自动下落间隔为 900ms。 |
| `testPauseFreezesDropAndIgnoresMovement` | `tests/game.test.js` | AC-2：暂停时冻结自动下落并忽略移动输入；恢复后继续运行。 |
| `testSpawnOverlapEndsGameAndRestartResetsState` | `tests/game.test.js` | AC-3：生成位置重叠立即结束；按 R 后棋盘、分数、行数、等级和状态重置。 |
| `testRejectedRotationKeepsOriginalOrientation` | `tests/game.test.js` | AC-5：旋转与墙、底部或已锁定方块碰撞时不改变朝向或位置；不执行墙踢。 |
| `testVerticalIBlockSpawnsInColumnsThreeToSix` | `tests/game.test.js` | AC-5：垂直 I 块生成列为 3–6。 |
| `testHealthzReturnsVersion100`（集成环境 `skip`） | `tests/game-implementation.test.js` | AC-6：部署服务的 `/healthz` 返回 200 JSON，版本为 `"1.0.0"`；由第 9 节部署验收覆盖。 |
| `testDeployedRootPageAndGameplay`（集成环境 `skip`） | `tests/game-implementation.test.js` | AC-1：部署根路径返回 200，页面显示初始信息和预览，棋盘及左右操作正常；由第 9 节上线验收覆盖。 |

## 5. 安全与合规

- 页面不新增用户输入持久化、凭据或服务端存储；不硬编码敏感信息。
- 不关闭 TLS 校验，不新增外部依赖，避免引入与需求无关的网络访问。
- 不删除资源、不删表、不跳过或禁用测试；恢复按键测试时须使其实际执行。
- 仅修改允许范围内的源码和测试文件。禁止改动 `.github/workflows/*`、`deploy/*`、`k8s/*`、`infra/*`、`*Dockerfile`、锁文件及敏感配置文件。
- 限制总改动不超过 15 个文件，业务代码新增不超过 400 行；业务代码改动配套测试。

## 6. 发布与回滚

经部署流水线：镜像 Trivy 扫描→ACR→AKS 滚动发布。发布后验证根路径游戏入口、键盘操作和 `/healthz`。如发现入口或健康检查异常，使用 `kubectl rollout undo` 或 revert PR 回滚。

## 7. 不改动范围

- 不改动 `.github/workflows/`、`deploy/`、`k8s/`、`infra/`、Dockerfile、锁文件及环境或证书文件。
- 不新增多人游戏、排行榜、持久化服务等功能，不改变 7-bag、计分、碰撞、键位或其他核心规则。
- 不改动 `src/game.js`、`src/renderer.js`，除非测试或代码检查证明入口接入必须调整，且调整符合本计划范围及文件数、行数限制。
- 不改动 `package.json`；继续使用仓库现有 `node --test` 验证方式。
- 不改动 `server.js`、`deploy/*`、`.github/workflows/*` 等禁止路径；AC-6 仅通过测试与部署验证核验。

## 8. 风险

- 实施前需检查现有代码和测试中的模块启动、DOM 模拟及 `keydown` 测试情况，再确定所需最小改动。
- `index.html` 返回 200 依赖部署服务能从根路径提供仓库根目录静态文件；此项需通过集成环境验证，不能仅由 HTML 结构测试证明。
- 健康检查虽在需求中说明已支持，但仍需核验其实际状态码、JSON 格式及版本值；如契约不符，应按第 1 节范围处理并配套测试。
- 浏览器模拟测试恢复后，须确认测试真实触发键盘事件并断言游戏行为，避免只验证事件监听存在。

## 9. 非自动化验收

| AC | 验收阈值 | 验证方式（人工/压测/上线后业务数据） | 负责人或时机 |
|---|---|---|---|
| AC-1 | 指定部署地址根路径返回 200；主画布为 300×600 并呈现 10×20 棋盘，信息区显示初始状态，预览区显示下一个方块；←/→操作有效且不发生越界碰撞。 | 人工：部署后使用现代浏览器访问页面并操作游戏。 | 发布后，由验收人员执行。 |
| AC-2 | 累计消除 10 行后等级为 2、间隔为 900ms；计分符合消行规则；暂停时状态显示 Paused、下落冻结且移动输入无效。 | 人工：在浏览器中完成消行和暂停操作，检查信息显示及运行行为。 | 集成环境或发布后，由验收人员执行。 |
| AC-3 | 生成重叠时显示 Game Over；按 R 后棋盘清空，分数、行数、等级及状态恢复为 `0 / 0 / 1 / Playing`。 | 人工：在浏览器中验证结束及重启流程。 | 集成环境或发布后，由验收人员执行。 |
| AC-6 | `GET /healthz` 返回 HTTP 200 JSON，且 `version` 为 `"1.0.0"`。 | 人工：在部署环境请求健康检查接口并核对响应。 | 发布后，由运维或验收人员执行。 |
| NFR：性能与容量 | 自动下落间隔符合 `max(100, 1000-(level-1)*100)` 毫秒，最小值不低于 100ms；小游戏在目标现代浏览器中可流畅操作；单用户使用正常。需求未规定 FPS 或并发量化阈值，不另设数值门槛。 | 人工：浏览器中观察下落节奏及操作响应；无需压测。 | 集成环境或发布后，由验收人员执行。 |

## 评审意见落实

- **产品负责人 alexawang：同意**——采纳会签意见；按冻结需求实现入口页及游戏交互，不扩展至多人、排行榜或持久化功能。
- **研发负责人 alexawang：同意**——采纳会签意见；遵循现有核心模块和测试方式，限定改动范围，并对根路径和健康检查进行部署验证。
- **人工意见：从改动范围表删除 `server.js`，并避免提出修改 `server.js`**——与门禁冲突，未采纳。AC-6 涉及服务端接口，必须在第 1 节明确列出 `server.js`；计划仅要求核验现状，只有契约不满足时才作最小修正并配套测试。
- **人工意见：AC-6 现状已满足，只在测试中核验；根路径静态入口不满足时交运维处理**——部分采纳。保留对现有 `/healthz` 的核验，未将“已线上验证”视作当前输入中可证实的事实；根路径能否提供新增入口仍列为集成环境验收风险，不修改禁止路径。

### 本版修订说明

- 对“删除 `server.js` 改动范围项”的意见：与门禁冲突，未采纳；保留 `server.js` 行以满足服务端接口验收范围要求，并明确仅在契约不符时作最小修正。
- 对“`/healthz` 已线上验证满足契约”的意见：未据此认定现状，保留实际核验步骤及 AC-6 部署验收。
- 对“根路径静态入口问题交运维处理”的意见：部分采纳；将根路径静态服务能力列为集成环境验收风险，计划通过新增入口页并验证部署结果，不改动禁止路径。

---
冻结 V3 · hash 6f4e341bf696

| 会签角色 | 签署人 | 结论 | 意见 | 时间 |
|---|---|---|---|---|
| 架构师 | alexawang | 同意 | 同意 | 2026-12-05 04:40:40 |
| 研发负责人 | alexawang | 同意 | 同意 | 2026-12-05 04:40:40 |

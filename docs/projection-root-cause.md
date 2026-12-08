# 目标读取成功 · 竞技记录被拒的根因

## 一、目标读取已修复并验证（真实运行输出）
```
本会话任务：修正 AI 教练与会话的联动及 UI：实现一个会话对应一个任务…
类别：写功能；本轮未列出待办
下一步：让 AI 针对「…」列出可验收的步骤
阶段：1. 仓库探索 → 2. 影响范围与计划 → 3. 实现功能 → 4. 补充测试 → 5. Diff 与回归评审
验收 Gate：context-understood（探索记录与引用路径）；…
```
**「一个会话对应一个任务」这条链路真正通了**：目标 → 契约 → 阶段 → Gate → 下一步建议，全部来自该会话自己的记录。

根因是层级读错：`goal` 投影值是 `{ goal: { objective, … }, roundsStarted, … }`，宿主状态再包 `current`，目标在 `current.goal.objective`。此前读 `state.objective`、`current.objective` 都少一层。

## 二、竞技记录被拒的根因（两个）
诊断行给出了决定性线索：`收到记录 1082 条，最近一次 unparseable`。

### 1. `presentationMeta` 才是可靠通道
查 DSH 源码 `createSuccessResult`：
```js
let meta
if (exec.parent === void 0 && tool.output.presentationMeta !== void 0)
  meta = tool.output.presentationMeta(exec.arguments, value)
```
`meta` 会被写进 `tool/result` 事件的 `data.meta`，**不经过文本**。而此前我把记录作为文本末尾的一行 `COACH-RECORD {…}`，长结果被截断后 JSON 只剩一半 → `unparseable`。

现在三个工具都通过 `presentationMeta` 返回 `coachRecord`，投影**优先读 `event.data.meta.coachRecord`**，文本标记仅作旧记录兜底。

### 2. 竞技记录的字段位置错了（真正让记录被整条拒绝的原因）
`judgedBy` / `directionOnly` / `hardGate` 被放在了记录的**顶层**（与 `arena` 平级），而 schema 要求它们在 `arena` 内部。于是每一份竞技记录都校验失败、被静默丢弃——界面两轮看不到竞技记录就是这个原因，而 `arena` 字段永远为 null。

已修，并加了两条测试：正确的结构必须被接受；**错误的结构必须被拒绝并报告原因**（把这个失败模式本身钉住）。

## 三、诊断能力（这次靠它破案）
投影现在自报：
- `seen`：处理过多少工具结果；
- `diagnostics.channel`：来自 `meta` 还是文本；
- `lastKind` / `lastRejected` / `lastDetail`：最近一条记录的类型、被拒原因、无法解析时的原文片段。

这次能定位，全靠「面板记录」那一行把 `unparseable` 和计数打出来——在此之前"没显示"是无法归因的。

## 四、验证
`npm run check` 退出码 0：**86 项行为测试 + 12 项契约检查**（`docs/final-check-output.txt`）。新增覆盖：目标路径（`goal.goal.objective`）、meta 通道优先、文本兜底、被拒记录不覆盖好记录、字段位置错误必须被拒、无关事件只计数。

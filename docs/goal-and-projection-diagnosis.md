# 目标读取与投影诊断（第三次重启后定位的两个根因）

## 诊断输出（真实运行，重启后）
```
这个会话还没有目标。先写下要完成的目标，教练才能拆解阶段与验收条件。
目标投影诊断：session=session-2e81571d-…；state键=[current,seenGoalIds,failure]；current有值
面板记录：已注册；契约尚未生成，竞技尚未运行，更新于事件 #5055
```

## 根因一：目标路径读错（已确认）
查 DSH 源码 `goalProjectionSchema`：
```js
z.union([z.object({
  goal: z.object({ id, revision, objective, phase, blockedReason?, maxGoalRounds }),
  roundsStarted, createdAt, updatedAt,
}), z.null()])
```
投影的 wire 值是 `{ goal: { objective, … }, roundsStarted, … }`，宿主状态再包一层 `current`。所以目标在 **`goalState.current.goal.objective`**；我此前读 `state.objective`、后来读 `current.objective` 都不对，因此"current 有值"但目标为空。

已修：宿主按 `current.goal.objective → goal.objective → current.objective → objective` 逐层回退；客户端同样兼容 wire 形状（`values.goal.goal.objective`）。

## 根因二：投影收不到记录（已加自报能力）
`tool/result` 的结构已从 DSH 源码确认无误：`session.append("tool/result", { turn, step, message })`，`message.content` 是内容块数组——我的读取方式正确。所以问题在"记录到达后被拒"或"没到达"，此前无法区分。

已让投影自报：
- `seen`：处理过多少个工具结果；
- `diagnostics.lastKind`：最近一条是 contract / arena / decision / unparseable / unknown；
- `diagnostics.lastRejected`：schema 具体拒绝了什么（字段路径 + 原因）；
- `diagnostics.lastDetail`：无法解析时保留原文前 160 字；
- 被拒的记录**不会覆盖**已存的好记录。

这些会直接显示在 `coach_session_task` 的「面板记录」一行里，例如：
```
面板记录：已注册；契约已生成，竞技尚未运行，抉择 1 条，更新于事件 #5055；
收到记录 2 条，最近一次 arena（被拒：arena.judgedBy: Invalid input）
```

## 为什么之前界面看不到
两种可能现在都能被一行字区分：
- 「收到记录 0 条」→ 事件没到（注册时机或事件类型问题）；
- 「最近一次 arena（被拒：…）」→ 到了但 schema 不认（就能照着修字段）。

## 验证
`npm run check` 退出码 0：**82 项行为测试 + 12 项契约检查**（`docs/final-check-output.txt`）。
新增测试：目标按 `{goal:{objective}}` 读取、裸 wire 形状也能读、确实无目标时报 no-goal、投影记录 `seen`/被拒原因/无法解析原文、被拒记录不覆盖好记录、无关输出不覆盖最近记录。

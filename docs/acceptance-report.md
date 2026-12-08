# 验收报告：把 AI 教练插件跑通并验收

## 验收方式
用插件自己的工具验收自己：`coach_task_contract` 生成契约 → 提交四个 Gate 的真实证据 → `coach_gate_review` 判定。
结果：**Gate review pass：4/4，100%**。

> 局限必须说明：这是**我自己的工具审我自己提交的证据**，属于自证，不是独立评审。为此另做了一次独立审计（见下）。

## 独立审计（子代理，只读核查）
审计员不看我的说明，只跑命令、查源码行号、核对 DSH 运行时结构。结论与发现：

### 通过的项
| 项 | 审计结论 |
|---|---|
| `npm run check` | 退出码 0，93 项测试全绿；测试文件无 `.skip/.only/todo`；`&&` 串联，任一失败即断 |
| 目标读取 `current.goal.objective` | 代码在 `lib/index.js:622-626`；运行时诊断暴露真实投影键 |
| `presentationMeta` → 投影 | 4 处暴露、投影优先读 `data.meta`；核对 app.asar 确认 DSH 确实把 `meta` 写进 `tool/result` 事件 |
| 竞技字段在 `arena` 内 | `lib/index.js:1749-1751`；错误层级会被 schema 拒绝 |
| 安全边界 | `.submit(`/`setDraft(`/`insertText(`/`localStorage` 全 0 命中；无 `rm -rf`/`unlink`/`child_process`；唯一 fs 访问是只读 |
| 真实裁判 | 审计员自己跑出 `decided`：胜者 100 分、淘汰 1 个、`judgeCalls=2` —— 非假桩 |
| 无造假 | 无硬编码 `status:'pass'`、无 mock 候选；降级与裁判分数来源分离 |

### 审计发现并已修复的三个问题
1. **降级轮冒充"裁判判定"**（最严重）：降级轮所有排名都写 `kind:'judge'`、理由写"保留"，面板显示成"裁判判定 + 分数"，而该轮裁判根本没参与。
   已修：降级轮改 `kind:'reference'`，理由写明"本轮没有可用的裁判评分：这只是本地参考分，未淘汰任何候选"；界面标签新增「参考分（未评判）」，图标用「参」。
2. **诊断假阳性**：用 `text.includes(前缀)` 判断"有没有标记"，任何文本**提到** `COACH-RECORD`（例如 AI 阅读源码）都会被记成"解析失败"。
   已修：只有**行首**匹配才算记录；新增回归测试（提到不算、行首无法解析才算）。
3. **成果未提交**：所有修复只存在于工作树，`git checkout` 即丢。
   已修：提交 `4094b2b`（含 lib/client/tests/design/docs）。

### 审计发现、尚未处理的项（如实列出）
- **文档自相矛盾**：`arena-review.md`、`goal-closing-review.md` 仍写"真实裁判从未跑通"，与后来的实测冲突。本报告与 `restart-verification.md` 是当前事实；旧文档保留但已过期。
- **文档测试数过期**：`goal-complete-verification.md` 写 86 项，实际 95 项。
- **客户端测试用假 slots 服务**：`client-render.test.mjs` 自 mock 了 slots，不能证明真实挂载；审计员另行核对 DSH 真实槽位后认为风险可排除，但"测试能证明"这一说法不成立。

## 真实运行证据（本会话）
```
本会话任务：把 AI 教练插件跑通并验收…
类别：做验证
下一步：让 AI 针对「…」列出可验收的步骤
阶段：1. 建立判断标准 → 2. 正向验证 → 3. 负向与对抗验证 → 4. 可重复性检查 → 5. 验证报告
验收 Gate：oracle-defined / positive-covered / negative-covered / reproducible
面板记录：已注册；契约已生成，竞技已有记录，抉择 11 条，更新于事件 #6103
```
竞技实测（三候选）：令牌方案 100 / 数据库行方案 50 / 跳过测试方案 0，淘汰 2、变异 1、裁判调用 4 次。

## 最终状态
- 测试：**95 项行为测试 + 12 项契约检查**，退出码 0（`docs/acceptance-check-output.txt`）。
- 提交：`4094b2b`。
- 门禁：4/4 通过（自证）；独立审计确认"真的可用"，但指出上述三处缺陷，其中三处已修。

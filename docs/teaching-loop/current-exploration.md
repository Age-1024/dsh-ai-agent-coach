# 教学闭环仓库探索（本轮）

## 当前目标与边界

用户要求完成 AI 教练内部功能，本轮契约 ID `coach-feature-补齐-ai-教练的原生人工选拔与会话教学闭环`，完整哈希 `3a380146a551d1935f93b52ca879faa8b077978b87f20c611764a290762d0010`。当前只处理阶段 `feature-stage-1` 仓库探索；既有未提交更改保留，不更改业务代码或运行真实竞技。

## 真实入口与缺口

1. 界面 `client/client.js:258-312` 的 JudgingCard 仍只是复制 `coach_record_decision` 提示词；源码上方“使用原生命令”的注释与真实行为不符，不能视作可用的人工保存入口。
2. Host `lib/index.js:2032-2053` 已注册 `/coach-judge`；`lib/human-judgments.js:7-24,53-94,101-136` 要求 requestId、runId/runHash、contractHash、candidateId/candidateHash、人工评分和理由，核对会话、版本、选拔资格；只有配对的 user command/run 与 command/done 才写入人工评判投影，结果不授权执行。
3. Client `client/client.js:397-436,443-491` 通过对应会话的 `coachTask` 实时投影呈现报告；当前 JudgingCard 接收候选排名摘要，但没有拿到完整场次候选版本、用户操作字段、该会话原生命令结果或持久回执。
4. Host `commands.execute` 的 Inspect 契约指出：原生命令执行记录 `command/run` 和 `command/done`，不送模型；客户端 `sessions` Inspect 的 `SessionFace.command(line)` 返回 RemoteResult<{matched:boolean}>，仅说明匹配，不能当持久保存成功。需要用同一 Session 的实时投影确认配对的 receipt/requestId，并明确失败、超时和重复行为。
5. `client/client.js` 第 352-360 行附近对应的测试在 `scripts/client-render.test.mjs:352-360,384-400` 目前验证不自动发送消息且人工按钮仅复制提示。这些是现有行为证据，不等于需求已实现；后续修正应保留不自动发聊天/不覆写草稿的边界，替换“复制即完成”的旧预期。
6. `lib/automatic-coach.js` 已有按主会话作用域的动态指导；`lib/stage-records.js`、`lib/stage-tool.js` 已有按契约哈希的阶段报告，执行者报告和结构 Gate 不等于独立验收。上一轮独立复核与离线结果见 `milestone1-review.md` 与 `milestone2-review.md`，不应等同真实 GUI 或真实候选执行成功。

## 待后续阶段处理的风险

- 客户端用户操作要绑定精确 Session ID、完整场次/候选版本，不能在异步切换会话后误投另一会话；dispose/并发/超时/重复请求要可测。
- 只能以投影中经过配对校验的原生 receipt 表示保存，transport `matched` 非保存回执；既存历史摘要不具备完整身份时只读展示，不伪造可操作候选。
- 人工选择、裁判排名、Gate 结构检查均不是执行授权；不得自动执行候选代码、发聊天、启动模型、部署或覆写草稿。
- 现有工作区包含用户/先前工作未提交改动；`git status --short` 已在本轮只读确认，不能回退或覆盖无关变更。
- 当前 Host 代码戳 `e14e1d97` 与磁盘 `lib/index.js` 同前八位；这是截至本次 `coach_session_task` 的 Host 观察，不证明随后编辑或客户端修改已加载；真实 GUI 端到端仍需实际证据。

## 阶段状态

探索报告是执行者记录；未做独立评审、未验证本轮新功能、未把任何 Gate 判为独立通过。后续实施、测试和全链路审查均不属于本阶段。

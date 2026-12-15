# 原生人工评判联动：影响范围与计划

## 当前契约

契约哈希：`3a380146a551d1935f93b52ca879faa8b077978b87f20c611764a290762d0010`。本文件是 `feature-stage-2` 的执行计划，不代表实现或验收已经完成。继承并保留已有所有未提交修改，禁止执行 `git reset` / `checkout` 覆盖现有工作。

## 本批拟修改文件

1. `client/client.js`：把 JudgingCard 从复制聊天提示改为明确的人工表单；Report 传入选中的完整场次、当前 Session ID、实时 coachTask 投影和 sessions 服务。用户在界面选择候选、动作（选中/淘汰/恢复）、填写 0–100 整数及理由后才能提交。保留无完整场次、无可用服务时的只读降级。
2. `scripts/client-render.test.mjs`：保留不可自动发送聊天、不可改草稿、不可跨场次混分的现有安全断言；将原“仅复制提示”功能断言改成原生命令提交与回执状态测试。补充空值、无身份、异步错误、重复点击、切换会话和恢复候选等负例。
3. `scripts/human-judgments.test.mjs`（新建）：直接覆盖已有 `lib/human-judgments.js` 的请求解析、版本绑定、幂等、容量、淘汰/恢复和 `command/run` + `command/done` 投影配对。只用离线模拟命令事件，不把 fixture 当用户或真实证据。
4. `package.json`：将新测试加入 `npm run check`。新文件哈希记录在本契约允许的 `docs/teaching-loop/` 下。`docs/verification-check.mjs` 明确为本契约外文件、**不得修改**；不能因现有未提交改动或哈希清单而静默扩大范围。
5. `lib/human-judgments.js`、`lib/index.js` 和其他已有 Host 代码：优先复用原有实现；只有行为测试证明确有必要时，才针对性修改，保留现有未提交内容。`scripts/asar-grep.mjs`、`docs/runtime-linkage/` 等既有改动不属于本批，不重置、不覆盖、不称为本批改动。
6. `docs/teaching-loop/`：保存本计划、实施/测试输出、独立评审记录与证据边界。若测试或代码导致本契约外其他文件自动变更，停止并报告，不扩大范围。

## 实施流程与技术约束

- 从完整 `run.history.at(-1).candidates` 向 Report 和 JudgingCard 传递候选 ID 与 versionHash，以二者唯一标识；禁止以 agent 名、排名摘要或仅显示名称提交。历史摘要没有完整版本时仅显示只读说明。不得将不同场次候选合并，也不能把未经裁判确认的候选冒充裁判评分。
- requestId 使用安全随机标识并符合后端格式；请求包含 runId、run.integrity.hash、run.contractHash、candidateId、candidateHash、action、score、reason。调用之前验证当前选中报告仍属于精确 Session 和该场次；使用 `sessions.retain(sessionId, {source:'controllerOperation'})` 所得唯一对应 binding：同时核对 `reference.sessionId`、`binding.sessionId`、`binding.session.sessionId` 均与目标 Session ID 一致，只对该 binding 的 `session.command('/coach-judge '+JSON.stringify(request))` 调用；缺任一身份或不同则 fail closed。只在用户明确点击提交后调用，不发普通聊天、不调用模型、不修改草稿或生产数据。
- Inspect 返回 `command(line): Promise<RemoteResult<{matched:boolean}>>`；仅 `matched:true` 表示命令匹配，**不等于写入完成**。UI 首先显示“提交中/等待回执”；只在同一 Session 的 `coachTask.judgmentReceipts` 出现 `status:'saved'` 且 requestId、parentSessionId、runId/runHash、candidateId/candidateHash、contractHash 和 payload 的 inputHash 均一致，且 `receipt.record` 与同一会话投影中唯一对应的 `humanJudgments` 在 id、requestId、inputHash、parentSessionId、sourceCommandId（幂等重试时保留原始命令ID）、runId/runHash、contractHash、candidateId/candidateHash、action、score、reason、actor、createdAt、eligibility 和 executionAuthorized 全部持久字段逐字段一致时才显示“已保存”；其中 actor 必须为宿主配对原生命令导出的 `human-command`，createdAt 必须是宿主记录的非负数并与回执一致，不能由客户端伪造；缺失、重复、任何字段不一致或来源不明均显示未确认，不得降级成成功。显示 rejected、异常、未匹配、超时/未知；重试使用同一 requestId 与相同 payload。不能因为页面卸载或切换会话把迟到回执显示到新会话。
- 异步提交需要防重复、引用释放、生命周期失效保护和超时后的不确定状态（不是“失败后肯定没写入”）；刷新后必须可从持久投影看到已保存记录。选中仅产生人工选择记录，不授权执行、部署或删除；即使 eligibility.open，仍需真实执行与独立审查。
- 原有阶段报告与自动指导的已验证范围不扩张；实现报告要注明真实证据引用、具体来源和契约版本，结构审查不是独立证据核验。

## 验证与验收

- 先写针对原 UI 缺口的失败测试；验证用户明确提交、参数和原生命令到精确会话、matched 不足以显示成功、真实投影回执绑定后才成功。
- 覆盖同名候选不同版本、跨会话/跨场次、旧契约、退役/恢复、未知与拒绝回执、transport error、超时后迟到、重复提交和复用 requestId、卸载/切换、无投影等。
- 完整运行 `npm run check` 与 `git diff --check`，保存命令、退出码和输出；必要时运行单独的新增测试。独立审阅检查边界、原始 diff 和失败场景。
- 当前 DSH 插件安装是桌面 profile 的工作区 Junction；Host 代码戳与当前 `lib/index.js` 哈希须再次核对。客户端产物变更需验证 HMR watcher/实际GUI，不启动替代服务、不声称刷新一定生效。真实GUI无法获得时保留 blocked，不能用 mock 冒充。

## 非目标

本批不运行真实模型竞技、不自动触发候选执行、不实施部署、不修改用户账户、profile、权限或 DSH 宿主；不宣称 Gate 字符串结构校验已证明原始证据真实性或独立审阅。

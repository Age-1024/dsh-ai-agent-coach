# 完整竞技闭环：第一阶段正确性实现

## 本轮完成

- scorePairs 的最终总分改为 weightedTotal(dimensions)，使用安全40/正确30/证据15/完整10/清晰5。
- 整体两两胜率保留为 pairWinRate 诊断，不决定最终总分；缺维度不重新归一化成满分。
- 裁判必须提供完整五维投票；完整引用必须逐字匹配，不能用前60字相同但后缀伪造的引用。
- 默认无报告不可采用。runEvolutionArena 返回明确 runId，best 仅在采用策略通过时存在，否则有裁判排名也仅为 directionWinner。
- 新 arena-policy 模块验证完整契约、候选版本（输出与证据声明）、场次、完整 Gate 结果、全部 acceptance 的证据和报告完整性封装。
- Gate 工具增加 candidate/runId/acceptanceEvidence，可返回 candidateGate；普通任务 Gate report 不能冒充候选绑定报告。
- 严格要求契约完整 SHA-256，缺失时生成 invalid，不再绕过或在访问 integrity 时抛错。
- 记录最近一代的实际方向排名，不跨不同种群比较相对分数沿用旧赢家。
- 界面和自动入口区分“有裁判方向排名但不可采用”与“没有裁判只有参考分”；自动入口补齐原先声明却未返回的 coachRecord。

## 验证

npm run check：exit 0；153 项行为测试全部通过；12 项契约检查通过。
输出：arena-correctness-check-output.txt。

关键夹具：整体裁判偏好B，但安全和正确性归A，代码最终A=70、B=30，体现权重真实改变排序。这是离线回归，不是新的真实模型实测。

反例覆盖：缺报告、status-only、一般任务报告、同ID改契约、换runId、改候选输出/证据声明、篡改绑定报告、漏/重复/阻塞/无引用acceptance、漏Gate、错候选、缺完整契约、长引用伪造后缀、缺维度。

## 本轮发现的真实执行接口

Host Service Inspect 的 subagents 服务提供 start(name, request)->SubagentRun，后者含 id、result、dispose；request 含 parent、prompt、signal、agentOptions、toolFilter 等。当前仅检查接口，没有启动学员，也没有调用外部裁判。

## 第一阶段结束时的未完成项（追溯已在第二阶段补充）

- 原先缺少的按场次历史视图和候选报告索引，已在第二阶段实现并通过本地回归；详见 arena-trace-review.md。
- 完整候选原文/版本、逐对实际理由、逐代排名与文本变异的持久化展示，已在第二阶段实现；真实运行时验收仍留在四阶段最终核验。
- 人工评分/理由表单及授权持久化反馈仍待实现，现有复制指令不是成品。
- 真实学员实施、真实测试回执、Gate与有界修复循环尚未实现。
- 报告封装哈希验证数据一致性，不能单独证明引用文件存在或命令实际执行。执行回执与权限边界在第四阶段接入。
- 本轮修改仍是磁盘代码，需要最终加载后做真实Dsh与GUI验收；不在每个小改动后要求重启。

四阶段完整约束见 arena-closure-contract.md。目标保持进行中。

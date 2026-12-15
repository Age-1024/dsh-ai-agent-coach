# Host加载诊断：真实记录与新代码对照

## 本轮事实

- coach_session_task 当前实际Host代码戳仍为 e14e1d97。
- 当前磁盘 lib/index.js SHA256前8位为 1cbff557。
- 未重跑候选、裁判或人工命令，未修改profile或重启任何进程。

## 对真实数据的新代码重放

scripts/verify-live-human-command.mjs 增加diagnostic模式，使用本会话已落盘、按真实场次完整性封印校验的记录，调用新模块humanCandidateReference（新Node进程，不是运行中Host）。输出 native-ui-live-diagnostic.json。

实际3条不同requestId的保存记录均完整。新代码推导最后有效人工方向：
- runId: native-ui-real-candidates-v1
- candidateId: native-plan-b
- candidateHash: bfdcaef0761b79b54bb86876c08d6ce4c48f2df14c698ef6b5419fd9739c7b63
- humanJudgmentId: human-ee5bf20f33821f710b7cb4448a225357c7ba25a5e49c339ec0bb50969362878a
- sourceCommandId: cmd-c1fd80b0-3
- kind: human-direction-reference
- executionAuthorized: false

这证明新代码能处理当前真实记录，不能当作运行Host已载入新模块；当前运行时上下文仍未呈现这项人工参考。

## 下一步（必须由用户完成）

请在保存其他会话工作后，完整退出并重启DeepSeek Harness应用，回到本会话后发送“继续”。仅刷新页面不能证明Host ESM模块缓存已重载。随后先核对实际代码戳是否为1cbff557，以及实际上下文candidateReference是否与上述B/版本/command一致，再完成剩余Gate和最终验收。

本轮没有给整体目标标完成；记录型人工界面已通过此前用户GUI与真实日志核对，新增Host反馈仍待实际重载验证。

## 用户完整重启后的确认（已成立）

用户手动完整重启DSH后回到本会话。此后只读核对：

- coach_session_task 实际Host代码戳 = 1cbff557，与磁盘 lib/index.js 一致（此前为 e14e1d97）。
- 重启后本轮运行时上下文的 candidateReference 与 scripts/verify-live-human-command.mjs diagnostic 用新代码对真实落盘记录计算的 expectedReferenceFromFreshCode 逐字段一致：native-plan-b / bfdcaef0… / human-ee5bf20f… / cmd-c1fd80b0-3 / human-direction-reference / executionAuthorized=false。
- referenceMatchesPersistedSnapshot=true；两个候选的持久化versionHash与重算值一致（native-ui-live-diagnostic.json）。
- 重启后 npm run check：256项行为测试通过、0失败（post-restart-regression.txt）。
- 客户端 client/client.js 哈希 35e627b7… 与最终回归记录一致，即运行的是已测试版本。

结论：新增“人工选择→自动教练参考”的Host代码已在真实运行中加载并生效；该参考仍只是方向参考，不授权执行。剩余为最终独立验收复核与Gate证据提交。

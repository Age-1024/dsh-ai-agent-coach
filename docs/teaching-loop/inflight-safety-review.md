# 原生命令在途竞态：独立发现与临时防护

独立审阅者 `9258abb9-0cc0-4c20-a81a-8f54efcd0b45` 指出：实际 `SessionFace.command(line)` 接口未接受取消信号。前端 Promise.race 超时、AbortController取消retain或切换会话，都不能证明已经发出的宿主命令停止。之前提供的“重试同一请求”可能与尚在执行的首个命令并发。

本轮临时防护：移除未收到匹配持久回执时的所有重试入口；journal在未确认时继续阻止新请求；超时和恢复提示“命令可能仍在执行，不能重试”，不得声称已取消。journal过期不清除未知身份，不开放新请求。真实宿主并发幂等原子性尚无证明，不依靠同requestId来保证副作用恰一次。生产提交入口仍禁用。

实际React/jsdom离线挂载用例模拟：命令调用后切换会话，再让原命令完成——明确观察到宿主侧完成一次（切换不能撤销），无自动重发，回到原会话显示未确认且不能重试。`node --test scripts/native-judging-unit.test.mjs scripts/native-judging-mount.test.mjs`：exit0，17项passed；原始输出 inflight-safety-test.txt。

用户体验仍不完整：在途结果最终失联时该会话不自动恢复提交；需要设计宿主持久且原子去重/查询完成状态后才能重新开放安全重试。已请求独立复审本次防护。该记录不是生产Host、真实GUI或整个教学闭环验收。

# 会话投影阶段：独立审核与状态

## 范围和证据
- 本阶段新增 `lib/session-projection.js` 作为原型纯函数，按 Session 元数据和提交的日志事件生成一个稳定标识、首个目标、已报告的 todo 和其事件坐标。进度标记为未验证，不把模型自报视作 Gate 通过。
- `scripts/session-projection.test.mjs` 以 Node 自带 test 运行纯函数行为用例；命令：`node --test scripts/session-projection.test.mjs`，当前会话输出 9 tests / 9 pass / exit 0，详见 `docs/session-projection-test-output.txt`。
- 审核来源：本会话独立子代理对代码及 Cordis Inspect 的只读审核，最初为 needs_revision。主要发现可选 isError、fork 缺继承边界、特殊调用 ID、目标替换隐私、事件乱序、跨会话接入与冷会话状态等风险。
- 已在原型中覆盖缺省 isError、fork 缺边界、特殊 ID、替换目标时保守清空、不连续日志拒绝、轮次结束清理未结调用。以上仅为合成测试，不保证真实运行时语义。

## 未完成及 Gate
`session-isolation`: **blocked**。纯函数尚未注册到 DSH sessionProjections，也未接入现有大盘或侧栏；现存旧 UI 仍可能串绑定并自动提交消息，真实双会话、刷新、并发、迁移未测。

接入前必须处理：受认证的 session/event 路由和顺序一致性；订阅与快照之间的无丢失/补洞；受控的 Session 可见范围；surface 替换后准确重建而非永久隐藏目标；冷会话 live 状态不可由重放推定；不完整的调用、重复 call ID、并发 todo 的真实写入顺序；以及端到端实际测试。旧 localStorage 历史不应自动关联和删除。

`execution-trace`、`arena-authenticity`、`ui-and-regression`：**blocked / 尚未执行**。既有 `docs/verification-check.mjs` 存在未等待异步回调的问题，其 pass 不能证明异步用例通过。

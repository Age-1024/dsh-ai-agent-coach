# 原生人工评判：恢复与幂等继续实现

## 本阶段工作

- 经独立只读审查确认宿主同一 requestId+同一 inputHash 的重试会追加 `duplicate:true` 回执，但不会新增 humanJudgments。原客户端因为 receipt 数量不为一而永久无法确认；现仅允许多个独立 commandId 的回执同时绑定同一请求/会话/哈希并且记录完全一致，冲突或混合结果仍 unknown。
- 仅在用户明确勾选同意后，未来启用的表单才会把请求及理由以有界15分钟 sessionStorage journal 保存在当前浏览器标签；命令前写入失败即阻止提交。当前按钮仍明确锁定 `nativeJudgingReady=false`。
- 刷新读取journal时核对 Session、完整run/hash、contractHash、候选ID/version、有效期与严格请求字段，重新计算SHA256；不自动发送。用户显式重试使用原始requestId和payload；过期或异常 fail-closed。已确认 saved/rejected 才尝试清理。
- 该临时状态可能含用户填写的理由，必须经过表单勾选明确提示且提醒不要输入敏感信息；未实现跨设备/跨标签恢复。

## 离线验证

`node --check client/client.js` exit0；`node --test scripts/native-judging-unit.test.mjs` exit0，10项通过。覆盖Hash同宿主、精确会话、唯一人工记录、等价重复回执、冲突、journal基础隔离、存储失败、超时、迟到、引用释放。均为本地模拟，未提交真实业务命令。

## 未完成与风险

- 入口仍禁用；尚需覆盖实际挂载React表单与journal全生命周期、存储失效、重复/并发、刷新、过期和取消的更强行为测试；目标投影/Host版本和GUI仍需实际验证。
- 旧 client-render 测试7项仍失败（旧提示复制行为断言），尚未更新/替代；完整回归未通过，不得声明功能完成。
- 本轮代码已申请新的独立只读复核；结论尚待送达。

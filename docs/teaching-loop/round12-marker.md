# 无理由持久标记：实现中

独立审阅者 `072f241a-1725-4c9a-9c37-21cb50fc11c4` 指出：sessionStorage没有TTL；关闭或长时间暂停页面后，旧版保存的明文理由无法保证15分钟内删除，系统时钟异常也会延长保留，过期后无法对账晚到回执。

本轮修改：新请求仅持久化 schema、sessionId、requestId、runId、runHash、inputHash；理由、评分和候选内容只留运行内存，不写本地标记。用户明确同意保存身份/摘要，UI提示理由提交后仍可能在宿主会话日志可见。旧版有合法身份的pending在读取时立即迁移为无理由marker，与时间和当前场次是否变化无关。刷新不自动发命令；晚到后通过同一会话持久humanJudgments重建请求并重新计算hash，严格检查主回执、重复回执和全字段一致后才确认及清除标记。未知时仍锁住新请求和重试。

验证：先运行 `node --test scripts/native-judging-unit.test.mjs scripts/native-judging-mount.test.mjs` 记录15/19通过、4失败（旧测试与异步测试未适配）于 `round12-marker-before.txt`；修正测试适配后19/19通过，`round12-marker-after.txt`。这些是离线fixture，不是真实Host/GUI。

## 独立复核与追加修正

只读审阅者 `f20c1ef4-387f-4f68-8efd-6217e53e8c2d` 运行19/19专项通过，但指出旧pending迁移只验证外壳，若写入失败旧理由仍在；旧expired/v1字段校验不足。追加修复：旧expired墓碑要求完整身份格式；无效历史记录保持锁定、不作为成功和不发送。合法旧pending为了优先清除明文，即使当前场次不匹配也转换成只能对账的最小标记；其身份并不代表已证实，必须有同会话原生命令回执和人审记录，且重算摘要才可解锁。旧版损坏/无法识别身份的原始journal可能仍含明文；写入失败也无法删除，页面完全关闭时无法运行清理，绝不擅自删除未知用户数据。该追加修正尚未独立复审。

最终运行 `npm run check` exit0：240项行为测试、12项契约检查通过，见 `round12-final-regression.txt`；另运行真实React离线mount 5/5通过，见 `round12-final-mount.txt`（使用本机已有jsdom/React，不在npm check内）。

限制：rejected无记录时当前不能安全重建完整请求以对账，可能一直锁住；宿主原子去重尚未证明，实际提交入口仍默认禁用；真实Host和GUI尚未验证。不能称为功能交付。

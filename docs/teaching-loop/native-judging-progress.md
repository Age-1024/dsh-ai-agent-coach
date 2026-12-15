# 原生人工评判：实现中安全复核

## 当前状态

本阶段 `feature-stage-3` 尚在实现中，客户端 `nativeJudgingReady=false`，提交按钮禁用。初始客户端测试 `native-judging-initial-test.txt` exit 1；它仍包含旧版复制提示的断言，不能把失败改称通过，也不能因这项已知断言掩盖其他问题。

## 本轮独立检查

只读审查者 `9433661e-80aa-420c-bc4e-2448f2c0acfd` 检查了 `client/client.js`、宿主 `lib/human-judgments.js` 和实施计划。发现：
- 原生命令尚禁用，超时、同requestId重试及刷新恢复未实现。
- 旧异步检查只看mounted，不完整绑定Session/场次版本/请求代次。
- 回执多重匹配、严格布尔结果和释放异常需fail-closed。
- digest算法与宿主源码文本一致但还没有特殊值/浏览器实测；前端尚不能将匹配传输当成保存成功。

## 本轮修正（均尚未独立复审）

- 用组件epoch和sessionId/runId/runHash完整身份约束异步回调；切换时清除旧待处理状态。
- 多重/冲突回执不判成功；要求真实receipt schema及duplicate布尔值。
- 命令返回必须是`ok===true`与`matched===true`；释放失败不覆盖提交结果。
- 候选必须有ID、agent、64位版本哈希且选中版本唯一。
- `node --check client/client.js` 和 `git diff --check` exit 0；仅有Git换行提示。

## 本轮继续实现与验证

- 目标经用户明确请求继续后已恢复；活动实现仍限当前阶段3。
- `sendHumanCommand` 为会话获取及命令接纳设置15秒上限，超时提示保存状态未知、释放引用，不自动重发；会话获取超时后迟到不会发送命令。显式重试复用同一个requestId及payload。
- 回执等待15秒后显示未知；有未确定请求时不能创建新requestId。晚到的同会话持久回执仍可确认；切换/卸载后清除计时和状态。
- 新增 `scripts/native-judging-unit.test.mjs`：实际客户端bundle的请求哈希与Host SHA256（含中文）一致；配对回执、重复/冲突/篡改、三重Session身份、严格matched、服务失败、超时迟到与引用释放等8项离线测试通过（直接执行 `node --test scripts/native-judging-unit.test.mjs`，exit 0）。没有真实会话命令调用。
- 页面刷新后可显示同会话同场次的既有宿主人工记录；跨刷新重试未确认请求仍未实现，不能将未确认状态说成失败或保存。
- 提交按钮依旧禁用：单元测试不替代表单生命周期/重试/GUI与独立复审。现有7项旧客户端测试仍失败，不能宣布完整回归通过。

## 待完成

实现或明确解决跨刷新未确认请求恢复、异步待确认/拒绝回执完整链路、所有用户输入与场次切换的挂载测试；更新旧行为断言但保留原安全覆盖；新增人工命令宿主测试；完整回归与独立复核；实际GUI验收。完成后才能考虑启用按钮。不得把已实现的部分当作整个功能完成。

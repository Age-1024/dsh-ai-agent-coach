# 第八轮：回执来源复核与回归

独立审查者 `5cdece86-95cc-4767-88bf-1018dc812326` 提出：只有duplicate=true回执也能误判saved；清除sessionStorage未回读。先增加直接测试，`native-review-r8-before.txt` exit1；修复为恰有一个duplicate=false主回执、主sourceCommandId匹配、所有副本一致且commandId唯一有效；日志删除回读确认。`native-review-r8-after.txt` 12/12通过。

独立复审者 `4fb633f6-ad15-4d8c-8e4c-b4583f30badb` 实跑12/12通过，结论pass，**限定于verifyJudgmentReceipt与clearJudgmentJournal两个函数**；不覆盖完整UI或整个目标。

## 回归

- 历史7个测试保留在 `LegacyJudgingCard` 兼容组件，不删除原断言；另增加2项直接测试真实 `JudgingCard`：缺完整场次只读、选项包含当前场次唯一候选版本且入口仍禁用。注意：旧组件目前不用于实际报告，原历史测试不能作为新界面行为的证明。
- `package.json` 已把 `scripts/native-judging-unit.test.mjs` 纳入 check。
- `npm run check` exit0：237项行为测试通过、0失败；原始输出 `round8-final-regression.txt`。这是离线回归，不等于真实GUI或完整人工命令闭环验收。

## 未完成

`nativeJudgingReady=false` 仍禁止实际提交。挂载UI交互、跨刷新/存储竞争/过期失败、真实宿主原生命令+投影回执整链路、方案实际落实及独立复核未验证。不能把函数复核/离线全绿视为完整交付。还需严格审查sessionStorage journal实际生命周期与敏感理由处理。

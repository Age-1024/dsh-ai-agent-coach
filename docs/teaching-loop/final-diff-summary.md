# 最终改动范围摘要（供独立验收）

契约允许路径：lib/**、client/**、scripts/**、docs/teaching-loop/**、package.json。

## 已跟踪文件改动（git diff --stat）
- client/client.js：记录型人工评判表单、保存判定、未发送取消清理、已发送未知不重试、journal不含理由、Report显式enabled、版本标记native-human-r1。
- lib/index.js：coach-judge handler 主会话身份门禁、当前作用域投影优先；其余为既有阶段改动。
- package.json：check 纳入 human-reference/human-judgments/native-judging-unit；新增 check:native-ui。
- scripts/*：既有测试适配与新增断言（client-render、arena-records、coach-projection、gate-review、gate-projection-diagnosis、asar-grep）。
- docs/verification-check.mjs：仅哈希清单更新，属更早阶段；本批未再改。

## 新增文件（untracked，均在允许路径）
- lib/automatic-coach.js、lib/human-judgments.js、lib/record-source.js、lib/stage-records.js、lib/stage-tool.js
- scripts/automatic-coach.test.mjs、coach-source-fixture.mjs、human-command-fixtures.mjs、human-judgments.test.mjs、human-reference.test.mjs、inspect-coach-source-log.mjs、native-judging-mount.test.mjs、native-judging-unit.test.mjs、record-source.test.mjs、runtime-linkage-check.mjs、stage-records.test.mjs、verify-live-human-command.mjs
- docs/teaching-loop/**、docs/runtime-linkage/**（证据与诊断）

## 边界
- 未修改DSH宿主、profile、权限、模型账户；未部署。
- verify-live-human-command.mjs 的 diagnostic 模式会向 docs/teaching-loop 写证据JSON（允许路径内），不执行业务命令、不改会话状态；审查者子会话因缺DSH_SESSION_ID/DSH_HOME在第14行即失败，未写盘。
- 人工选择/ Gate结构检查均不构成执行授权或独立验收。

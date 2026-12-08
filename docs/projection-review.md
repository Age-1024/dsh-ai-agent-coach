# 功能补全（方案 A）：会话投影 + 面板读取

## 用户选择
方案 A：「宿主把契约/竞技写成会话投影，界面直接读」，并要求"再完善一点"。

## 做了什么
1. **界面结构重置为可用形态**。客户端服务目录实测只有 8 个服务（`layout`/`locale`/`sessions`/`slots`/`theme`/`timer`/`uiWorkspace`/`workspaces`），**没有 `sidebarRight`/`sidebarRightTabs`**，所以：
   - 删掉右侧栏标签及其全部死代码（它从未注册成功）；
   - 顶栏按钮改为 `layout.selectPanel('ai-agent-coach')`，切到主区面板（`layout` 确认存在）；
   - 主区做成两级：**大盘 ↔ 会话整体报告**，报告里再分「这一步的过程」「契约」「竞技记录」三块。
2. **新增会话投影 `coachTask`**（宿主半部）：这是界面能读到契约与竞技的唯一正路，和界面读 `todos`/`goal` 完全同构。
   - 三个工具在结果文本末尾追加一行 `COACH-RECORD {json}`；
   - 投影用纯函数 `applyCoachSessionEvent` 折叠这些行，得到 `{ contract, arena, updatedSeq }`；
   - schema 用 zod 校验，不符合的记录一律丢弃（不会半应用）；
   - 竞技记录含 `status/rounds/bestAgent/bestScore/decidedAt/eliminated/mutations/judgeMode/note`，**degraded 时 `bestAgent` 必为 null**。
   - 注册是**可选**的：拿不到投影服务时只失去面板记录，不会让整个插件加载失败。
3. **界面渲染**：有记录时显示契约（类别、阶段、每个 Gate 要求的证据）与竞技（状态、胜者或"未产生胜者"、代数、裁判模式、淘汰与变异数、原因）；没有记录时明确显示「尚未生成 / 尚未运行」，并给出要执行的工具名，不编造内容。
4. 依赖：把 `zod@4.6.7` 复制进插件 `node_modules` 并在 `package.json` 声明 `dependencies`（离线可用）。

## 验证
- `npm run check` 退出码 0。原始输出：`docs/ui-fix-check-output.txt`。
- 行为测试 59 项（客户端 12、投影 6、竞技 19、会话投影 11、会话任务 9、一致性 2），契约检查 12 项。
- 关键性质均有测试：记录只能来自真实工具输出；degraded 不得出现胜者；畸形/无关事件不改状态；两会话记录不串；注册缺失不致致命；界面在无记录时不编造。

## 未解决的关键问题（真实验证受阻）
**运行中的宿主始终没有加载本轮改动**。证据：本轮给契约工具加的 `COACH-RECORD` 行在实际调用输出里**没有出现**；新增的 `coach_session_task` 诊断行也不出现。

已确认 `plugin_manager` 的关闭/开启只能让 `apply` 重跑一次，**不会重新读取已改动的模块内容**（ESM 缓存）。因此：
- 投影是否注册成功、面板是否显示契约与竞技，**都无法在本次会话内验证**；
- 必须**完整重启 DeepSeek Harness 应用**后才会生效。

## 重启后如何自证（我给的自检入口）
在任意会话里调用 `coach_session_task`，输出里会有一行「面板记录：…」：
- `面板记录：已注册；契约尚未生成，竞技尚未运行` → 投影可用，界面应能显示"尚未生成/尚未运行"；
- `面板记录：未注册` → 投影没注册上，界面不会显示契约与竞技，需要继续排查；
- `无法读取…宿主未提供会话投影服务` → 与本次相同的注入问题，需换接入方式。

随后调用一次 `coach_task_contract`，再调用 `coach_session_task`，那行应变成「契约已生成」；此时界面里的报告页应出现阶段与 Gate。

# 界面重构：为什么按钮点了没反应

## 决定性证据（客户端服务目录，Inspect 实查）
运行中的客户端只暴露 8 个服务：`layout`、`locale`、`sessions`、`slots`、`theme`、`timer`、`uiWorkspace`、`workspaces`。

**没有 `sidebarRight`，也没有 `sidebarRightTabs`。**

因此：
- 旧代码用 `ctx.get('sidebarRightTabs')` 注册右侧栏标签 → 永远拿到 `undefined`，**那个标签从来没注册成功过**，右侧栏那段界面是死代码。
- 顶栏按钮只能退到 `layout.openRightbar(true,false)`：它只负责把右栏打开，**选不中我们的标签**；右栏本来就开着时，点击就没有任何可见变化——这就是"点了没反应"。

同一份 Inspect 也确认了真正可用的三个面：
- `main` 槽位：`dsh-ai-agent-coach / ai-agent-coach` **已注册、active**
- `conversation.session.header.utilities`：`ai-agent-coach-open` **已注册、active**
- `sidebar.panellist`：`ai-agent-coach` **已注册、active**

## 本轮改动
1. **删掉注册不了的右侧栏标签**及其全部死代码（约 90 行），不再假设不存在的服务。
2. **顶栏按钮改为切换主区面板**：调用 `layout.selectPanel('ai-agent-coach')`——`layout` 确实在服务目录里，且 `selectPanel` 是其方法。点它会有明确跳转，不再"没反应"。
3. **主区做成完整流程**（原来只有一张平铺列表，确实"看不到过程"）：
   - 大盘：每个会话一行（目标/状态/本轮待办/进行中步骤/独立验收）
   - 点任意一行 → **会话整体报告**：目标、本轮待办 x/y、会话状态、教练建议的下一步、这一步的逐项过程（✓ 已完成 / 进行中 / 待开始，每项标注是 AI 自报）、以及"契约与竞技由 AI 在会话中生成"的说明
   - 「返回大盘」回到列表
4. 移除"写入输入框"：它需要输入框动作，而面板拿不到可靠的会话草稿状态；为避免误触用户输入，直接去掉。

## 验证
- `npm run check` 退出码 0，原始输出：`docs/ui-fix-check-output.txt`。
- 行为测试 50 项（客户端 9、竞技 19、会话投影 11、会话任务 9、一致性 2），契约检查 12 项。
- 客户端测试覆盖：只认领三个真实存在的槽位（若再引用 `sidebarRight*` 即失败）、大盘按会话出数、报告只显示该会话自己的步骤、其余会话的步骤不得泄漏、顶栏按钮必须调用 `selectPanel('ai-agent-coach')`、子 Agent 会话无入口、缺 Hook 时降级。

## 仍未验证（必须说清）
- **没有在运行中的界面里确认渲染与点击**。我能拿到的只有注册状态（Inspect），不是画面。
- 插件重启**不会重新读取已改动的模块内容**，所以上面这些改动要大退重启应用才会生效。
- 因此"按钮现在能跳转""报告页能打开"这两句话目前只是**代码与测试层面的结论**，不是界面事实。

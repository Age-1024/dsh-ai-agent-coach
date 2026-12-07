# AI 教 AI 工程教练（dsh-ai-agent-coach）

**AI 工程教练**是一个面向 DeepSeek Harness（DSH）的任务闭环插件：它把“让 AI 做事”转成有目标、有阶段、有 Gate、有证据、可复盘的教学任务。

> 插件本身不修改用户文件、不执行命令、不调用生产环境。它负责生成契约、展示任务进度、帮助 AI 学会独立验收。

## 为什么做这个插件

AI 说“完成了”并不等于任务真的完成。需求可能不完整，改动可能越界，测试可能只覆盖了主流程，部署可能没有回滚方案。AI 工程教练用一个可复用的教学契约，把“完成”变成可检查的证据。

## MVP 能做什么

- DSH 侧栏里的任务工作台：任务列表、类别过滤、阶段进度和 Gate 得分。
- “新建教学任务”：填写目标、任务类别、执行模式、验收标准和允许路径。
- 三种模式：
  - **教练模式**：每个阶段都要求解释和提示。
  - **自动模式**：允许 AI 连续执行，最后必须独立评审。
  - **考试模式**：少给提示，测量 AI 的独立完成能力。
- 两个 Host 工具：
  - `coach_task_contract`：生成结构化任务契约。
  - `coach_gate_review`：根据证据确定性地返回 pass / fail / blocked。
- `/coach` 命令：快速查看使用方式或登记一个教学目标。
- 内置 `ai-engineering-coach` Skill：把教学循环、安全边界和证据标准注入 DSH。
- 任务契约和 Skill Markdown 一键复制。
- 使用 `localStorage` 保存任务，键为 `dsh-ai-agent-coach.tasks.v1`。

## 七类教学任务

1. **写需求**：目标澄清、用户故事、规则、边界和可测试验收标准。
2. **写功能**：仓库探索、影响范围、实现、测试、Diff 和回归。
3. **做验证**：判断标准、正向/负向/对抗验证、可重复报告。
4. **写技能**：触发条件、前置条件、步骤、禁区和 Skill 回归。
5. **使用 MCP**：工具目的、Schema、权限、副作用、调用预测和结果解读。
6. **运维演练**：Preflight、可观测性、故障注入、恢复和事故复盘。
7. **部署上线**：发布计划、预发布、灰度观测、停止条件和回滚。

## 安全姿态

- 工具是**纯生成/纯审查**：不会编辑文件、运行 shell、修改配置或部署。
- 涉及生产环境时，默认建议只读检查、dry-run、预发布、灰度和回滚演练。
- 没有对应证据的 Gate 不会自动通过。
- 不允许用删除测试、隐藏错误或扩大范围来“修绿”。
- MCP 调用前应说明目的、参数、权限、副作用和结果解释方式。

## 安装

通过 DSH 插件管理器安装：

```bash
dsh plugin --profile web add dsh-ai-agent-coach
```

或作为 npm 包安装到你的 DSH profile：

```bash
npm install dsh-ai-agent-coach
```

安装后重启 DSH（如果当前 profile 未启用 live patch reload），在侧栏打开 **AI 教练**。

## AI 使用示例

生成“带鉴权 API”的功能任务契约：

```json
{
  "goal": "给现有 Node 服务增加带鉴权的 /reports API",
  "category": "feature",
  "mode": "coach",
  "acceptance": [
    "未登录返回 401",
    "无权限返回 403",
    "授权用户可以分页读取报告"
  ],
  "allowedPaths": ["src/routes/**", "src/auth/**", "tests/**"]
}
```

然后把 `coach_task_contract` 的 `contract` 交给学员 AI 执行；任务结束时调用：

```json
{
  "contract": { "...": "coach_task_contract 返回的 contract" },
  "evidence": [
    { "gateId": "feature-stage-1", "status": "pass", "note": "已引用现有鉴权中间件" },
    { "gateId": "feature-stage-2", "status": "pass", "note": "Diff 仅包含允许路径" }
  ]
}
```

工具不会把“我已经完成”当成证据；必须提交与 Gate 对应的证据。

## 本地开发

```bash
npm install
npm run smoke
npm run check
```

本地验证不需要把包发布到 npm，也不会修改 DSH 的活动 profile。要在 DSH 中测试，可使用本地路径安装：

```bash
dsh plugin --profile web add E:/path/to/ai-agent-coach
```

## 市场上架文案

**标题**：AI 教 AI 工程教练

**一句话**：把需求、功能、验证、技能、MCP、运维和部署上线变成有阶段、有证据、能复盘的 AI 工程任务。

**详细描述**：AI 工程教练不是另一个聊天框，而是 DSH 里的任务契约与验收工作台。它让教练 AI 拆解目标，让执行 AI 分阶段完成，让独立 Gate 评审证据，并把重复的成功路径沉淀成 Skill。插件只生成和审查文本，不替用户执行危险操作，适合个人开发、团队规范和 Agent 能力训练。

## 路线图

- 0.1：契约、七类模板、Gate 审查、侧栏任务工作台。
- 0.2：连接 Session/Workspace 事件，自动收集 Diff、命令和工具调用证据（仍由用户控制权限）。
- 0.3：Skill 工厂、Skill 回归测试和团队模板共享。
- 0.4：MCP 工具卡片与调用预测演练。
- 0.5：预发布/灰度/故障注入/回滚模拟器。

## 许可证

MIT

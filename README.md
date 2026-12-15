<div align="center">

# AI Agent Coach for DSH

**Turn AI engineering work into scoped, staged, evidence-backed teaching tasks inside DeepSeek Harness (DSH).**

[English](#english) · [简体中文](#简体中文) · [日本語](#日本語)

</div>

> The plugin generates and reviews contracts. It does not edit files, run commands, call production systems, or deploy changes.

<a id="english"></a>
## English

### What it solves

An agent saying “done” is not evidence. Requirements can be ambiguous, a diff can exceed scope, tests can miss negative cases, and a deployment can lack a proven rollback. AI Agent Coach turns work into a staged contract with explicit acceptance criteria and evidence-based review gates.

### Features

- DSH sidebar workspace with task cards, category filters, stage progress, and Gate scores.
- Task form for goal, category, mode, acceptance criteria, and allowed paths.
- Three modes: **Coach**, **Autopilot**, and **Exam**.
- Host tools: `coach_task_contract`, `coach_autonomous_orchestrate`, `coach_prompt_pack`, `coach_gate_review`, and `coach_evolution_arena`.
- One-line autonomous orchestration: classify a goal, prepare independent Agent candidates, ask a judge to rank/eliminate/mutate, run self-check and produce a repair plan. The output is an auditable plan; it does not execute candidate commands or silently modify files.
- Multi-agent evolution arena: candidates work independently, a stronger judge ranks them, low-ranked candidates are eliminated from the current arena, and survivors mutate into the next generation.
- `/coach` command for quick usage and goal registration.
- Bundled `ai-engineering-coach` skill.
- Copy task contracts and Skill Markdown from the detail view.
- Local persistence under `dsh-ai-agent-coach.tasks.v1`.

### Seven task categories

- **Requirements**: clarify goals, rules, edge cases, and testable acceptance criteria.
- **Feature**: explore the repository, plan scope, implement, test, and review the diff.
- **Verification**: define oracles; test positive, negative, and adversarial behavior; report reproducibly.
- **Skill**: extract triggers, prerequisites, repeatable steps, safety boundaries, and regression cases.
- **MCP**: understand purpose, schema, permissions, side effects, call prediction, and result interpretation.
- **Operations**: run preflight, observability, failure drills, recovery, and incident review.
- **Deployment**: prepare, stage, canary, observe, stop, and prove rollback.

### Safety

- Autonomous orchestration generates and evaluates candidate plans, but does not execute candidate commands, edit files, write configuration, or deploy.
- Generation and review only: no file edits, shell execution, configuration writes, or deployment.
- Production work should begin with read-only inspection, dry-run, staging, canary, and rollback rehearsal.
- A Gate cannot pass without matching evidence.
- Do not delete tests, hide failures, or expand scope to make a result green.
- MCP calls should declare purpose, parameters, permissions, side effects, and interpretation before invocation.

### Install

```bash
dsh plugin --profile web add dsh-ai-agent-coach
```

Or install it into a DSH profile with npm:

```bash
npm install dsh-ai-agent-coach
```

Open **AI Coach** from the sidebar after installation. Restart DSH if your profile does not support live patch reload.

### Tool example

Run one-line autonomous orchestration:

```json
{
  "goal": "为 MCP 接口增加权限校验并上线灰度",
  "candidateCount": 3,
  "rounds": 2,
  "survivorCount": 1,
  "mutationCount": 2
}
```

The result includes automatic category classification, the generated contract, candidate-team roles, per-generation rankings, eliminated candidates, the best survivor, self-checks, repair actions, and retained learning history. Self-check is not an independent Gate pass.

Create a contract for adding an authenticated API:

```json
{
  "goal": "Add an authenticated /reports API to an existing Node service",
  "category": "feature",
  "mode": "coach",
  "acceptance": [
    "Unauthenticated requests return 401",
    "Unauthorized users return 403",
    "Authorized users can read paginated reports"
  ],
  "allowedPaths": ["src/routes/**", "src/auth/**", "tests/**"]
}
```

Pass the resulting `contract` to the learner agent. At the end, review it with evidence:

```json
{
  "contract": { "...": "contract from coach_task_contract" },
  "evidence": [
    { "gateId": "context-understood", "status": "pass", "note": "Reviewer checked the real auth entry point", "evidenceRef": "review://diff/abc123" },
    { "gateId": "scope-controlled", "status": "pass", "note": "Reviewer checked the real diff paths", "evidenceRef": "review://diff/abc123" }
  ]
}
```

A pass requires a valid exact Gate ID plus a non-empty `note` and at least one `evidenceRef`, `source`, or `command`. Missing or unknown status is invalid; conflicting duplicate evidence makes the review invalid. The reviewer does not treat a self-reported “done” as evidence.

#### Contract integrity interoperability

Every generated contract carries a top-level `integrity` object. Independent reviewers must use the published [`lib/contract-integrity.js`](lib/contract-integrity.js) protocol (`stable-json-v1`): remove only the top-level `integrity`, sort object keys recursively, preserve array order, encode primitives with `JSON.stringify`, then SHA-256 the UTF-8 canonical string and emit lowercase hex. Run `node scripts/contract-integrity-cli.mjs contract.json` to diagnose `expected` versus `actual` hashes. A reviewer must reject mismatches; it must not silently strip fields or accept a summary projection as a full contract.

### Multi-agent evolution arena

Give independent candidate agents the same goal, then let a stronger judge compare their outputs. The arena ranks candidates on correctness, completeness, evidence, safety, and clarity. Low-ranked candidates are removed from that arena only; survivors can be mutated to explore counterexamples, minimal changes, stronger evidence, architectural alternatives, or adversarial review. Rankings, elimination reasons, and mutation history are retained. If no judge model route is available, the plugin uses deterministic local scoring and labels the result as degraded.

### Local development

```bash
npm install
npm run smoke
npm run check
node docs/verification-check.mjs
```

To test a local checkout in DSH without publishing to npm:

```bash
dsh plugin --profile web add /path/to/ai-agent-coach
```

Do not run `npm publish` until the package metadata, repository URL, icon, screenshots, and release notes have been reviewed.

### Roadmap

- **0.1**: contracts, seven templates, Gate review, and the sidebar workspace.
- **0.2**: optional Session/Workspace evidence adapters for diffs, commands, and tool calls.
- **0.3**: Skill factory, Skill regression tests, and team templates.
- **0.4**: MCP tool cards and call-prediction exercises.
- **0.5**: staging, canary, failure-drill, and rollback simulator.

### License

MIT

[Back to language selection](#ai-agent-coach-for-dsh)

---

<a id="简体中文"></a>
## 简体中文

### 解决什么问题

AI 说“完成了”并不等于任务真的完成。需求可能不完整，改动可能越界，测试可能漏掉负向场景，部署也可能没有经过验证的回滚方案。AI Agent Coach 把工程任务转成分阶段契约，并通过明确的验收标准和证据 Gate 进行审查。

### 功能

- DSH 侧栏任务工作台：任务卡片、类别筛选、阶段进度和 Gate 得分。
- 新建任务表单：目标、类别、模式、验收标准和允许修改的路径。
- 三种模式：**教练模式**、**自动模式**和**考试模式**。
- Host 工具：`coach_task_contract`、`coach_gate_review` 和 `coach_evolution_arena`。
- 多智能体进化竞技场：候选 AI 独立产出，由更强的裁判模型排序；低分候选仅在当前竞技场中淘汰，胜者变异后进入下一代。
- `/coach` 命令：快速查看用法或登记教学目标。
- 内置 `ai-engineering-coach` Skill。
- 在任务详情页复制任务契约和 Skill Markdown。
- 使用 `dsh-ai-agent-coach.tasks.v1` 在本地保存任务。

### 七类教学任务

1. **需求**：澄清目标、规则、边界情况和可测试的验收标准。
2. **功能**：探索仓库、规划范围、实现、测试并审查 Diff。
3. **验证**：定义判定标准，覆盖正向、负向和对抗场景，并生成可复现报告。
4. **Skill**：提取触发条件、前置条件、可重复步骤、安全边界和回归用例。
5. **MCP**：理解工具目的、Schema、权限、副作用、调用预测和结果解读。
6. **运维**：执行 Preflight、可观测性检查、故障演练、恢复和事故复盘。
7. **部署**：准备发布、预发布、灰度、观测、停止条件和回滚证明。

### 安全边界

- 仅生成和审查：不会编辑文件、执行 Shell、写入配置或部署。
- 生产环境工作应从只读检查、Dry Run、预发布、灰度和回滚演练开始。
- 没有匹配证据的 Gate 不会通过。
- 不要通过删除测试、隐藏失败或扩大范围来“修绿”。
- 调用 MCP 前应说明目的、参数、权限、副作用和结果解释方式。

### 安装

```bash
dsh plugin --profile web add dsh-ai-agent-coach
```

也可以通过 npm 安装到 DSH profile：

```bash
npm install dsh-ai-agent-coach
```

安装后从侧栏打开 **AI 教练**。如果当前 profile 不支持 Live Patch Reload，请重启 DSH。

### 工具示例

为新增一个带鉴权的 API 创建任务契约：

```json
{
  "goal": "给现有 Node 服务增加带鉴权的 /reports API",
  "category": "feature",
  "mode": "coach",
  "acceptance": [
    "未登录请求返回 401",
    "无权限用户返回 403",
    "已授权用户可以分页读取报告"
  ],
  "allowedPaths": ["src/routes/**", "src/auth/**", "tests/**"]
}
```

将返回的 `contract` 交给学员 AI。任务结束后，提供对应证据进行审查：

```json
{
  "contract": { "...": "coach_task_contract 返回的 contract" },
  "evidence": [
    { "gateId": "feature-stage-1", "status": "pass", "note": "已引用现有鉴权中间件" },
    { "gateId": "feature-stage-2", "status": "pass", "note": "Diff 仅包含允许路径" }
  ]
}
```

审查器不会把 AI 自述“已经完成”当成证据。

### 多智能体进化竞技场

让多个候选 Agent 独立完成同一目标，再由更强的裁判模型比较结果。竞技场按正确性、完整性、证据、安全性和清晰度进行排名。低分候选只会从当前竞技场中移除，不会删除项目文件或历史证据。胜者可以通过反例探索、最小化改动、增强证据、架构替代方案或对抗评审等方式变异。系统保留排名、淘汰原因和变异历史。没有可用裁判模型路由时，插件会使用确定性的本地评分，并明确标记为降级结果。

### 本地开发

```bash
npm install
npm run smoke
npm run check
node docs/verification-check.mjs
```

无需发布 npm，即可在 DSH 中测试本地代码：

```bash
dsh plugin --profile web add /path/to/ai-agent-coach
```

在确认包元数据、仓库地址、图标、截图和发布说明之前，不要运行 `npm publish`。

### 路线图

- **0.1**：任务契约、七类模板、Gate 审查和侧栏工作台。
- **0.2**：可选的 Session/Workspace 证据适配器，用于收集 Diff、命令和工具调用信息。
- **0.3**：Skill 工厂、Skill 回归测试和团队模板。
- **0.4**：MCP 工具卡片和调用预测练习。
- **0.5**：预发布、灰度、故障演练和回滚模拟器。

### 许可证

MIT

[返回语言选择](#ai-agent-coach-for-dsh)

---

<a id="日本語"></a>
## 日本語

### 解決する課題

エージェントが「完了しました」と報告しても、それだけでは完了の証拠になりません。要件が曖昧だったり、変更範囲を超えていたり、テストで異常系を見落としたり、検証済みのロールバック手順がないままデプロイされたりすることがあります。AI Agent Coach は、作業を段階的な契約に整理し、明確な受け入れ基準と証拠に基づく Gate でレビューします。

### 主な機能

- DSH サイドバーのタスクワークスペース：タスクカード、カテゴリフィルター、ステージ進捗、Gate スコア。
- 目標、カテゴリ、モード、受け入れ基準、変更許可パスを設定できるタスクフォーム。
- **コーチ**、**自動実行**、**試験**の3つのモード。
- Host ツール：`coach_task_contract`、`coach_gate_review`、`coach_evolution_arena`。
- マルチエージェント進化アリーナ：候補が独立して回答し、より強い判定モデルが順位付けします。下位候補は現在のアリーナ内でのみ除外され、生き残った候補は変異して次世代に進みます。
- 使用方法の確認や目標登録を行う `/coach` コマンド。
- `ai-engineering-coach` Skill を同梱。
- 詳細画面からタスク契約と Skill Markdown をコピー。
- `dsh-ai-agent-coach.tasks.v1` を使ったローカル保存。

### 7つのタスクカテゴリ

1. **要件**：目標、ルール、境界条件、テスト可能な受け入れ基準を明確化。
2. **機能**：リポジトリ調査、範囲の計画、実装、テスト、Diff のレビュー。
3. **検証**：判定基準を定義し、正常系・異常系・敵対的なケースをテストして再現可能なレポートを作成。
4. **Skill**：トリガー、前提条件、再現可能な手順、安全上の境界、回帰テストを整理。
5. **MCP**：目的、Schema、権限、副作用、呼び出し予測、結果の解釈を確認。
6. **運用**：Preflight、可観測性、障害訓練、復旧、インシデントレビューを実施。
7. **デプロイ**：準備、ステージング、カナリア、監視、停止条件、ロールバックの証明。

### 安全性

- 生成とレビューのみ：ファイル編集、Shell 実行、設定変更、デプロイは行いません。
- 本番作業は読み取り専用の調査、Dry Run、ステージング、カナリア、ロールバック訓練から始めてください。
- 対応する証拠がなければ Gate は通過しません。
- テストの削除、失敗の隠蔽、範囲の拡大によって結果を無理に成功扱いにしないでください。
- MCP を呼び出す前に、目的、パラメーター、権限、副作用、結果の解釈方法を明示してください。

### インストール

```bash
dsh plugin --profile web add dsh-ai-agent-coach
```

npm を使って DSH profile にインストールすることもできます。

```bash
npm install dsh-ai-agent-coach
```

インストール後、サイドバーから **AI Coach** を開きます。現在の profile が Live Patch Reload に対応していない場合は、DSH を再起動してください。

### ツールの使用例

認証付き API を追加するタスク契約を作成します。

```json
{
  "goal": "既存の Node サービスに認証付きの /reports API を追加する",
  "category": "feature",
  "mode": "coach",
  "acceptance": [
    "未認証のリクエストは 401 を返す",
    "権限のないユーザーには 403 を返す",
    "認証済みユーザーはページネーション付きでレポートを取得できる"
  ],
  "allowedPaths": ["src/routes/**", "src/auth/**", "tests/**"]
}
```

返された `contract` を学習対象の Agent に渡します。完了後、証拠を添えてレビューします。

```json
{
  "contract": { "...": "coach_task_contract が返した contract" },
  "evidence": [
    { "gateId": "feature-stage-1", "status": "pass", "note": "既存の認証ミドルウェアを参照した" },
    { "gateId": "feature-stage-2", "status": "pass", "note": "Diff は許可されたパス内に収まっている" }
  ]
}
```

レビューでは、エージェント自身の「完了しました」という報告だけを証拠として扱いません。

### マルチエージェント進化アリーナ

複数の候補 Agent に同じ目標へ独立して取り組ませ、より強い判定モデルで結果を比較できます。正確性、完全性、証拠、安全性、明確さを基準に順位付けします。下位候補は現在のアリーナからのみ除外され、プロジェクトファイルや過去の証拠は削除されません。勝者は、反例の検討、変更の最小化、証拠の強化、アーキテクチャの再検討、敵対的レビューなどの方向で変異できます。順位、除外理由、変異履歴は保存されます。判定モデルのルートを利用できない場合は、決定的なローカルスコアリングに切り替え、機能縮退中であることを明示します。

### ローカル開発

```bash
npm install
npm run smoke
npm run check
node docs/verification-check.mjs
```

npm に公開せず、ローカルのコードを DSH でテストするには次を実行します。

```bash
dsh plugin --profile web add /path/to/ai-agent-coach
```

パッケージ情報、リポジトリ URL、アイコン、スクリーンショット、リリースノートを確認するまで `npm publish` を実行しないでください。

### ロードマップ

- **0.1**：契約、7種類のテンプレート、Gate レビュー、サイドバーワークスペース。
- **0.2**：Diff、コマンド、ツール呼び出しの証拠を扱う任意の Session/Workspace アダプター。
- **0.3**：Skill ファクトリー、Skill 回帰テスト、チーム用テンプレート。
- **0.4**：MCP ツールカードと呼び出し予測演習。
- **0.5**：ステージング、カナリア、障害訓練、ロールバックのシミュレーター。

### ライセンス

MIT

[言語選択に戻る](#ai-agent-coach-for-dsh)

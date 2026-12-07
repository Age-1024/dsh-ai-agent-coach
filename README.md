# AI Agent Coach for DSH

**AI Agent Coach** turns AI engineering work into scoped, staged, evidence-backed teaching tasks inside DeepSeek Harness (DSH).

> The plugin generates and reviews contracts. It does not edit files, run commands, call production systems, or deploy changes.

## What it solves

An agent saying “done” is not evidence. Requirements can be ambiguous, a diff can exceed scope, tests can miss negative cases, and a deployment can lack a proven rollback. AI Agent Coach makes completion observable through a reusable task contract.

## MVP

- A DSH sidebar workspace with task cards, category filters, stage progress, and Gate score.
- A task form for goal, category, mode, acceptance criteria, and allowed paths.
- Three modes: Coach, Autopilot, and Exam.
- Host tools: `coach_task_contract`, `coach_gate_review`, and `coach_evolution_arena`.
- Multi-agent evolution arena: independent candidate outputs are ranked by a stronger judge model, tail candidates are eliminated, and survivors mutate into the next generation.
- `/coach` command for quick usage and goal registration.
- Bundled `ai-engineering-coach` skill.
- Copy task-contract and Skill Markdown from the detail view.
- Local persistence under `dsh-ai-agent-coach.tasks.v1`.

## Seven categories

- **Requirements**: clarify goals, rules, edge cases, and testable acceptance.
- **Feature**: explore the repository, plan scope, implement, test, and review the diff.
- **Verification**: define oracles, test positive/negative/adversarial behavior, and report reproducibly.
- **Skill**: extract triggers, prerequisites, repeatable steps, safety boundaries, and regression cases.
- **MCP**: understand purpose, schema, permissions, side effects, call prediction, and result interpretation.
- **Operations**: run preflight, observability, failure drills, recovery, and incident review.
- **Deployment**: prepare, stage, canary, observe, stop, and prove rollback.

## Safety posture

- Generation and review only: no file edits, shell execution, configuration writes, or deployment.
- Production work should begin with read-only inspection, dry-run, staging, canary, and rollback rehearsal.
- A Gate without matching evidence cannot pass.
- Do not delete tests, hide failures, or expand scope to make a result green.
- MCP calls should declare purpose, parameters, permissions, side effects, and interpretation before invocation.

## Install

```bash
dsh plugin --profile web add dsh-ai-agent-coach
```

Or install it into a DSH profile with npm:

```bash
npm install dsh-ai-agent-coach
```

After installation, **AI Coach** appears as a first-class DSH sidebar entry. Open it to access the full coaching workspace and evolution arena.

## Tool example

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
    { "gateId": "feature-stage-1", "status": "pass", "note": "Existing auth middleware was cited" },
    { "gateId": "feature-stage-2", "status": "pass", "note": "Diff stays inside allowed paths" }
  ]
}
```

The reviewer does not treat a self-reported “done” as evidence.

## Local development

```bash
npm install
npm run smoke
npm run check
```

For a local DSH install:

```bash
dsh plugin --profile web add E:/path/to/ai-agent-coach
```

Do not run `npm publish` until the package metadata, repository URL, icon, screenshots, and release notes have been reviewed.

## Market listing copy

**Title**: AI Agent Coach for DSH

**Short description**: Turn requirements, features, verification, skills, MCP, operations, and deployment into staged, evidence-backed AI engineering tasks.

**Long description**: AI Agent Coach is a task-contract and independent-review workspace for DSH. A coach agent decomposes the goal, a learner agent works stage by stage, and an independent Gate review checks evidence. Repeatable success paths can be copied into reusable Skills. The plugin is intentionally safe by default: it generates and reviews text without executing risky operations for the user.

## Roadmap

- 0.1: contracts, seven templates, Gate review, and the sidebar workspace.
- 0.2: optional Session/Workspace evidence adapters for diffs, commands, and tool calls.
- 0.3: Skill factory, Skill regression tests, and team templates.
- 0.4: MCP tool cards and call-prediction exercises.
- 0.5: staging/canary/failure-drill/rollback simulator.

## License

MIT

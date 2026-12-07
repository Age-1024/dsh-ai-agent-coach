import { readFileSync } from 'node:fs'

export const name = 'dsh-ai-agent-coach'
export const inject = ['tools', 'commands']

const CATEGORIES = Object.freeze([
  'requirements',
  'feature',
  'verification',
  'skill',
  'mcp',
  'operations',
  'deployment',
])
const MODES = Object.freeze(['coach', 'autopilot', 'exam'])

const CATEGORY_LABELS = Object.freeze({
  requirements: '写需求',
  feature: '写功能',
  verification: '做验证',
  skill: '写技能',
  mcp: '使用 MCP',
  operations: '运维演练',
  deployment: '部署上线',
})

const MODE_LABELS = Object.freeze({
  coach: '教练模式',
  autopilot: '自动模式',
  exam: '考试模式',
})

const COMMON_RULES = Object.freeze([
  '先定义可观察的目标、范围和验收标准，再开始执行。',
  '执行 AI 不能凭一句“已完成”宣布任务通过，必须提交可复核证据。',
  '禁止为了变绿而删除测试、隐藏失败、扩大修改范围或跳过关键场景。',
  '涉及生产环境、敏感数据或不可逆操作时，优先使用只读检查、dry-run、预发布和回滚演练。',
])

const BLUEPRINTS = Object.freeze({
  requirements: {
    stages: ['目标澄清', '用户故事与规则', '验收标准', '边界场景', '独立评审'],
    gates: [
      ['goal-clear', '目标、角色、输入和期望结果清楚', '需求说明或问题清单'],
      ['acceptance-testable', '验收标准可执行、可观察、无歧义', '验收标准与示例'],
      ['edge-covered', '异常、权限、空值和边界场景已覆盖', '边界场景表'],
      ['review-independent', '评审者没有只引用执行者自报结果', '独立评审结论'],
    ],
    artifacts: ['requirements.md', 'user-stories.md', 'acceptance-tests.md', 'open-questions.md'],
  },
  feature: {
    stages: ['仓库探索', '影响范围与计划', '实现功能', '补充测试', 'Diff 与回归评审'],
    gates: [
      ['context-understood', '找到现有约定、相似实现和真实入口', '探索记录与引用路径'],
      ['scope-controlled', '修改范围符合允许路径，没有无关改动', '文件清单与 Diff 摘要'],
      ['behavior-correct', '主流程、错误处理和兼容行为符合契约', '实现说明与行为证据'],
      ['regression-covered', '新增和回归测试覆盖关键正反例', '测试命令与输出'],
    ],
    artifacts: ['implementation-plan.md', 'source-diff.md', 'test-plan.md', 'review-report.md'],
  },
  verification: {
    stages: ['建立判断标准', '正向验证', '负向与对抗验证', '可重复性检查', '验证报告'],
    gates: [
      ['oracle-defined', '每项检查都有预期结果，而不只是“运行成功”', '验证矩阵'],
      ['positive-covered', '主流程和正常输入验证通过', '正向测试证据'],
      ['negative-covered', '错误、超时、重复、权限和边界场景已验证', '负向测试证据'],
      ['reproducible', '别人可以按同样命令重现结论', '命令、环境和时间戳'],
    ],
    artifacts: ['verification-matrix.md', 'verification-report.md', 'failure-cases.md'],
  },
  skill: {
    stages: ['识别触发条件', '提取前置条件', '编写步骤与禁区', '加入验证与回归', 'Skill 评审'],
    gates: [
      ['trigger-specific', '明确何时使用、何时不使用这个 Skill', '适用场景与反例'],
      ['procedure-repeatable', '步骤按顺序可重复执行，不依赖隐含记忆', '操作步骤'],
      ['safety-explicit', '权限、敏感操作和停止条件写清楚', '安全边界'],
      ['regression-ready', '有最小回归案例和成功判据', '回归案例'],
    ],
    artifacts: ['SKILL.md', 'skill-examples.md', 'skill-regression.md'],
  },
  mcp: {
    stages: ['确认工具目的', '理解 Schema 与权限', '预测调用', '执行与解读结果', '工具卡片复盘'],
    gates: [
      ['tool-purpose', '说清工具解决的问题和不能解决的问题', 'Tool Card 目的段'],
      ['schema-safe', '参数、权限、敏感字段和副作用已检查', '参数检查记录'],
      ['call-justified', '调用前说明原因、参数和预期结果', '调用预测'],
      ['result-interpreted', '结果被正确解释，没有把工具输出当成未经验证的事实', '结果解读与后续动作'],
    ],
    artifacts: ['mcp-tool-card.md', 'call-prediction.md', 'result-interpretation.md'],
  },
  operations: {
    stages: ['现状与风险盘点', 'Preflight 检查', '可观测性与故障演练', '恢复或回滚', '事故复盘'],
    gates: [
      ['preflight', '环境、版本、依赖、备份和权限检查完成', 'Preflight 清单'],
      ['observable', '日志、指标、告警和健康检查足以判断状态', '可观测性证据'],
      ['failure-drill', '至少演练一个超时、依赖失败或资源异常', '故障注入记录'],
      ['recovery-proven', '恢复路径或回滚路径真实可执行', '恢复/回滚证据'],
    ],
    artifacts: ['preflight-checklist.md', 'observability-plan.md', 'incident-report.md', 'rollback-plan.md'],
  },
  deployment: {
    stages: ['发布计划', '预发布验证', '灰度或分批发布', '上线观测', '回滚与复盘'],
    gates: [
      ['release-ready', '版本、变更、依赖、负责人和停止条件明确', '发布计划'],
      ['staging-green', '预发布环境通过关键验证', '预发布报告'],
      ['canary-observed', '灰度期间监控核心指标并定义停发阈值', '灰度观测记录'],
      ['rollback-proven', '回滚命令、数据策略和恢复验证已演练', '回滚证据'],
    ],
    artifacts: ['deployment-plan.md', 'preflight-checklist.md', 'observability-plan.md', 'rollback-plan.md'],
  },
})

function text(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback
}

function list(value) {
  if (!Array.isArray(value)) return []
  return value.map((item) => text(item)).filter(Boolean)
}

function slug(value) {
  return text(value, 'untitled')
    .toLocaleLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'untitled'
}

function normalizeCategory(value) {
  return CATEGORIES.includes(value) ? value : 'feature'
}

function normalizeMode(value) {
  return MODES.includes(value) ? value : 'coach'
}

function gateObject([id, title, evidence]) {
  return { id, title, evidence, status: 'pending' }
}

export function buildTaskContract(input = {}) {
  const goal = text(input.goal, '完成一个可验收的 AI 工程任务')
  const category = normalizeCategory(input.category)
  const mode = normalizeMode(input.mode)
  const blueprint = BLUEPRINTS[category]
  const acceptance = list(input.acceptance)
  const allowedPaths = list(input.allowedPaths)
  const contract = {
    schema: 'dsh-ai-agent-coach/task-contract/v1',
    id: `coach-${category}-${slug(goal)}`,
    title: `${CATEGORY_LABELS[category]}：${goal}`,
    goal,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    mode,
    modeLabel: MODE_LABELS[mode],
    stages: blueprint.stages.map((title, index) => ({
      id: `${category}-stage-${index + 1}`,
      order: index + 1,
      title,
      status: index === 0 ? 'ready' : 'pending',
    })),
    gates: blueprint.gates.map(gateObject),
    acceptance: acceptance.length > 0 ? acceptance : ['交付物满足目标，并能用证据复核。'],
    allowedPaths: allowedPaths.length > 0 ? allowedPaths : ['由任务启动前明确声明'],
    artifacts: [...blueprint.artifacts],
    safetyRules: [...COMMON_RULES],
    evidenceChecklist: [
      '目标理解与未决问题',
      '范围内文件或工具清单',
      '每个验收标准的结果与证据',
      '验证命令、输入、输出和环境',
      '未解决风险、停止条件与回滚说明',
    ],
    reviewer: 'independent-reviewer',
    createdBy: 'dsh-ai-agent-coach',
  }
  return contract
}

function renderContract(contract) {
  const lines = [
    `# ${contract.title}`,
    '',
    `- Contract: \`${contract.id}\``,
    `- Category: ${contract.categoryLabel}`,
    `- Mode: ${contract.modeLabel}`,
    '',
    '## Goal',
    contract.goal,
    '',
    '## Stages',
    ...contract.stages.map((stage) => `${stage.order}. ${stage.title}`),
    '',
    '## Acceptance',
    ...contract.acceptance.map((item) => `- [ ] ${item}`),
    '',
    '## Gates',
    ...contract.gates.map((gate) => `- **${gate.id}** ${gate.title} — evidence: ${gate.evidence}`),
    '',
    '## Allowed paths',
    ...contract.allowedPaths.map((item) => `- ${item}`),
    '',
    '## Suggested artifacts',
    ...contract.artifacts.map((item) => `- ${item}`),
    '',
    '## Safety rules',
    ...contract.safetyRules.map((item) => `- ${item}`),
    '',
    '## Evidence checklist',
    ...contract.evidenceChecklist.map((item) => `- [ ] ${item}`),
  ]
  return lines.join('\n')
}

function normalizeEvidence(value) {
  if (!Array.isArray(value)) return []
  return value.map((item) => {
    if (typeof item === 'string') return { gateId: '', status: 'pass', note: item }
    if (!item || typeof item !== 'object') return { gateId: '', status: 'fail', note: '' }
    return {
      gateId: text(item.gateId || item.id),
      status: ['pass', 'fail', 'blocked'].includes(item.status) ? item.status : 'pass',
      note: text(item.note || item.evidence || item.result),
      command: text(item.command),
    }
  })
}

export function reviewTaskContract(contractInput, evidenceInput) {
  const contract = contractInput && typeof contractInput === 'object' ? contractInput : {}
  const gates = Array.isArray(contract.gates) ? contract.gates : []
  const evidence = normalizeEvidence(evidenceInput)
  const results = gates.map((gate) => {
    const match = evidence.find((item) => item.gateId === gate.id)
      || evidence.find((item) => item.note && item.note.toLocaleLowerCase().includes(String(gate.title || '').toLocaleLowerCase()))
    const status = match?.status === 'pass' ? 'pass' : match?.status === 'blocked' ? 'blocked' : 'fail'
    return {
      gateId: gate.id || 'unknown-gate',
      title: gate.title || 'Unnamed gate',
      status,
      evidence: match?.note || '未提交与该 Gate 对应的证据',
      command: match?.command || '',
    }
  })
  const passed = results.filter((item) => item.status === 'pass').length
  const blocked = results.filter((item) => item.status === 'blocked').length
  const failed = results.filter((item) => item.status === 'fail').length
  const total = results.length
  const score = total === 0 ? 0 : Math.round((passed / total) * 100)
  const status = blocked > 0 ? 'blocked' : failed > 0 ? 'fail' : total > 0 ? 'pass' : 'fail'
  return {
    schema: 'dsh-ai-agent-coach/gate-review/v1',
    contractId: text(contract.id, 'unknown-contract'),
    contractTitle: text(contract.title, 'Untitled contract'),
    status,
    score,
    passed,
    failed,
    blocked,
    total,
    results,
    summary: `Gate review ${status}: ${passed}/${total} passed, score ${score}%${blocked ? `, ${blocked} blocked` : ''}.`,
  }
}

const CONTRACT_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string' },
      contract: { type: 'object', additionalProperties: true },
    },
    required: ['text', 'contract'],
  },
  render: (_args, value) => [{ type: 'text', text: value?.text || '' }],
}

const REVIEW_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string' },
      report: { type: 'object', additionalProperties: true },
    },
    required: ['text', 'report'],
  },
  render: (_args, value) => [{ type: 'text', text: value?.text || '' }],
}

const contractTool = {
  name: 'coach_task_contract',
  description: '为 AI 教 AI 工程任务生成结构化教学契约：目标、阶段、验收标准、独立 Gate、证据清单和安全边界。只生成文本，不修改文件、不执行命令。',
  parameters: {
    goal: { type: 'string', required: true, description: '要让学员 AI 完成的工程目标' },
    category: { type: 'string', enum: CATEGORIES, required: true, description: '任务类别' },
    mode: { type: 'string', enum: MODES, description: 'coach / autopilot / exam，默认 coach' },
    acceptance: { type: 'array', items: { type: 'string' }, description: '额外验收标准' },
    allowedPaths: { type: 'array', items: { type: 'string' }, description: '允许读取或修改的路径；只记录，不会实际修改' },
  },
  output: CONTRACT_OUTPUT,
  execute: async (args) => {
    const contract = buildTaskContract(args)
    return { text: renderContract(contract), contract }
  },
}

const reviewTool = {
  name: 'coach_gate_review',
  description: '独立检查 AI 工程任务的 Gate 证据，返回确定性的 pass / fail / blocked 报告；不会相信没有对应证据的完成声明。',
  parameters: {
    contract: { type: 'object', required: true, additionalProperties: true, description: 'coach_task_contract 返回的 contract 对象' },
    evidence: {
      type: 'array',
      required: true,
      items: { type: 'object', additionalProperties: true },
      description: '证据数组：每项可含 gateId、status(pass/fail/blocked)、note、command',
    },
  },
  output: REVIEW_OUTPUT,
  execute: async (args) => {
    const report = reviewTaskContract(args?.contract, args?.evidence)
    return { text: report.summary, report }
  },
}

function registerCoachSkill(ctx) {
  const register = (scope) => {
    try {
      const file = new URL('../skills/ai-engineering-coach/SKILL.md', import.meta.url)
      const source = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
      const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
      const meta = {}
      if (match) {
        for (const line of match[1].split(/\r?\n/)) {
          const separator = line.indexOf(':')
          if (separator > 0) meta[line.slice(0, separator).trim()] = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '')
        }
      }
      const skill = {
        name: meta.name || 'ai-engineering-coach',
        description: meta.description || 'Turn agent goals into evidence-backed engineering tasks.',
        whenToUse: meta.whenToUse,
        source: 'bundled',
        path: file.pathname,
        content: (match ? match[2] : source).trim(),
        resourceBase: { kind: 'directory', path: new URL('../skills/ai-engineering-coach/', import.meta.url).pathname },
      }
      scope.skills.register(skill)
    } catch (error) {
      ctx.logger?.warn?.(`[${name}] skill registration skipped: ${error?.message || error}`)
    }
  }
  try {
    if (typeof ctx.inject === 'function') ctx.inject(['skills'], register)
    else if (ctx.skills) register(ctx)
  } catch (error) {
    ctx.logger?.warn?.(`[${name}] optional skill service unavailable: ${error?.message || error}`)
  }
}

export function apply(ctx) {
  const disposers = []
  if (ctx.tools?.register) {
    disposers.push(ctx.tools.register(contractTool))
    disposers.push(ctx.tools.register(reviewTool))
  }
  if (ctx.commands?.register) {
    disposers.push(ctx.commands.register({
      name: 'coach',
      description: '查看 AI 工程教练的用法：/coach 或 /coach <目标>',
      input: { hint: '[目标]' },
      handler: ({ rawInput = '' } = {}) => ({
        kind: 'success',
        text: rawInput.trim()
          ? `已识别教学目标：${rawInput.trim()}\n请调用 coach_task_contract 生成契约，再用 coach_gate_review 独立验收。`
          : 'AI 工程教练：先调用 coach_task_contract 生成需求/功能/验证/MCP/运维/部署契约，再用 coach_gate_review 提交证据并验收。',
      }),
    }))
  }
  registerCoachSkill(ctx)
  return () => {
    for (const dispose of disposers.reverse()) {
      try { dispose?.() } catch { /* host is already disposing */ }
    }
  }
}

export { CATEGORIES, MODES, CATEGORY_LABELS, MODE_LABELS, BLUEPRINTS, renderContract }

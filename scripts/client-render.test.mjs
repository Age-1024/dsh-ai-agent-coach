// Executes the real browser bundle in a minimal harness so that a missing helper,
// a dead slot or a wrong navigation fails here instead of inside the running GUI.
// DSH ships its web React inside the application archive, so this uses a tiny
// createElement/useState stand-in and asserts on the element tree.
//
// It goes beyond "does it render": every event handler a render produced is
// invoked, and assertions read per-row text, so a label that merely appears in a
// footnote cannot satisfy them. It is not a live-UI verification.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTaskContract, coachRecordOf, reviewTaskContract, runEvolutionArena, createArenaRun } from '../lib/index.js'

import { stageStateOf, createStageReport } from '../lib/stage-records.js'

const source = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
const SESSION = 'session-aaaa-1111'
const CHILD = 'session-child-2222'
const rows = {
  [SESSION]: { id: SESSION, displayTitle: '', blank: false, running: false, projectionValues: { todos: [{ content: '调查', status: 'completed' }, { content: '实现', status: 'in_progress' }], goal: { objective: '修复会话联动' } } },
  [CHILD]: { id: CHILD, displayTitle: '子代理', blank: false, running: true, origin: 'subagent' },
  'session-archived-3333': { id: 'session-archived-3333', displayTitle: '已归档', blank: false, running: false, projectionValues: { todos: null } },
  'session-blank-4444': { id: 'session-blank-4444', displayTitle: '旧空白会话', blank: true, running: false },
  'session-unloaded-5555': { id: 'session-unloaded-5555', displayTitle: '未加载会话', blank: false, running: false },
  'session-none-6666': { id: 'session-none-6666', displayTitle: '无待办会话', blank: false, running: true, projectionValues: { todos: null } },
  'session-blankcurrent-7777': { id: 'session-blankcurrent-7777', displayTitle: '新空白会话', blank: true, running: false, retainedBy: { mainView: 1 } },
}

const React = {
  createElement(type, props, ...children) { return { type, props: { ...(props || {}), children } } },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
}

// Expands components into a plain element tree and records every handler.
function expand(node, handlers = []) {
  if (node === null || node === undefined || node === false || node === true) return null
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) {
    const items = node.map((item) => expand(item, handlers)).filter((item) => item !== null)
    return items.length ? items : null
  }
  if (typeof node.type === 'function') return expand(node.type(node.props), handlers)
  const props = {}
  for (const [key, value] of Object.entries(node.props || {})) {
    if (key === 'children' || value === undefined || value === false) continue
    if (typeof value === 'function') { handlers.push({ key, value }); continue }
    props[key] = value
  }
  return { type: node.type, props: { ...props, children: expand(node.props.children, handlers) } }
}
function nodes(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const item of node) nodes(item, out); return out }
  out.push(node)
  nodes(node.props.children, out)
  return out
}
const ownText = (node) => {
  const parts = []
    ;(function walk(item) {
      if (item === null || item === undefined || item === false || item === true) return
      if (typeof item === 'string' || typeof item === 'number') { parts.push(String(item)); return }
      if (Array.isArray(item)) { item.forEach(walk); return }
      walk(item.props.children)
    })(node ? node.props.children : null)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}
const byClass = (tree, cls) => nodes(tree).filter((node) => node.props.className === cls)
const textIn = (node, cls) => { const found = nodes(node).find((item) => item.props.className === cls); return found ? ownText(found) : '' }

const MAIN = 'main:ai-agent-coach'
const HEADER = 'conversation.session.header.utilities:ai-agent-coach-open'

function load({ withHooks = true, withLayout = true, react = React, sessions } = {}) {
  const slots = new Map()
  const selectedPanels = []
  const layout = { selectPanel(id) { selectedPanels.push(id) } }
  const uiWorkspace = { openSession(id) { openedSessions.push(id) } }
  const openedSessions = []
  const ctx = {
    // Injected services live on ctx, exactly as the client catalog documents.
    layout: withLayout ? layout : undefined,
    uiWorkspace,
    sessions,
    get(name) { return name === 'layout' && withLayout ? layout : undefined },
    slots: {
      inject(name, fn) { fn() },
      register(meta, fn) { slots.set(`${meta.name}:${meta.key || meta.id}`, fn); return () => {} },
    },
  }
  const useSessions = withHooks ? (selector) => selector({ ids: Object.keys(rows), byId: rows, phase: 'ready' }) : undefined
  const useWorkspaces = withHooks ? (selector) => selector({ phase: 'ready', archivedSessionIds: ['session-archived-3333'] }) : undefined
  const require = (id) => { if (id === 'react') return react; throw new Error(`unexpected require: ${id}`) }
  let plugin
  new Function('window', 'require', source)({ __ModuleLoader__: { load(mod) { plugin = mod.factory(require) } } }, require)
  assert.equal(plugin.name, 'dsh-ai-agent-coach')
  plugin.apply(ctx)
  const renderSlot = (key, props = {}) => {
    const fn = slots.get(key)
    assert.ok(fn, `slot ${key} is not registered`)
    const handlers = []
    const tree = expand(fn({ ...props, useSessions, useWorkspaces }), handlers)
    for (const { key: name, value } of handlers) assert.doesNotThrow(() => value({}), `handler ${name} of ${key} threw`)
    return tree
  }
  return { slots, renderSlot, selectedPanels, openedSessions }
}
const hooks = () => globalThis.__DSH_COACH_TEST_HOOKS__

test('the plugin claims exactly the surfaces the client exposes', () => {
  const { slots } = load()
  // sidebarRight / sidebarRightTabs are absent from the client service catalog, so
  // a right-sidebar tab could never register: only these three must exist.
  assert.deepEqual([...slots.keys()].sort(), ['conversation.session.header.utilities:ai-agent-coach-open', 'main:ai-agent-coach', 'sidebar.panellist:ai-agent-coach'].sort())
})

test('every registered slot renders and its handlers run', () => {
  const { slots, renderSlot } = load()
  for (const key of slots.keys()) assert.doesNotThrow(() => renderSlot(key, { sessionId: SESSION }), key)
})

test('overview lists one row per user session with that session own progress', () => {
  const tree = load().renderSlot(MAIN)
  const rowNodes = byClass(tree, 'aac-row')
  const titleOf = (row) => textIn(row, 'aac-row-title')
  assert.deepEqual(rowNodes.map(titleOf).sort(), ['修复会话联动', '新空白会话', '无待办会话', '未加载会话'].sort())
  const summary = (title) => textIn(rowNodes.find((row) => titleOf(row) === title), 'aac-row-sum')
  assert.match(summary('修复会话联动'), /本轮待办 1\/2/)
  assert.match(summary('修复会话联动'), /进行中：实现/)
  assert.match(summary('无待办会话'), /本轮未列出待办/)
  assert.match(summary('未加载会话'), /待办未加载/)
  for (const row of rowNodes) assert.match(textIn(row, 'aac-row-sum'), /Gate记录：未提交/)
  // Archived, non-current blank and subagent sessions are not listed as tasks.
  const page = ownText(tree)
  assert.doesNotMatch(page, /已归档|子代理|旧空白会话/)
})

test('the rendered client exposes its linkage revision and exact row identities', () => {
  const tree = load().renderSlot(MAIN)
  assert.equal(tree.props['data-aac-revision'], 'native-human-r1')
  assert.match(ownText(tree), /native-human-r1/)
  for (const row of byClass(tree, 'aac-row')) {
    assert.ok(rows[row.props['data-session-id']], 'each row must identify a real fixture session')
    assert.notEqual(row.props['data-session-id'], CHILD)
  }
})

test('the report shows that session goal, its steps and its next action', () => {
  const report = (id, onBack = () => {}) => expand(hooks().Report({ row: rows[id], onBack }))
  const tree = report(SESSION)
  const page = ownText(tree)
  assert.match(page, /修复会话联动/, 'the goal of that session is shown')
  assert.match(page, new RegExp(SESSION), 'the session id is shown so the report cannot be confused with another')
  assert.match(page, /调查/, 'completed step text is shown')
  assert.match(page, /AI 报告：已完成，待独立验收/)
  assert.match(page, /AI 报告：进行中/)
  assert.match(page, /教练建议的下一步/)
  assert.match(textIn(tree, 'aac-guide-step'), /^实现$/, 'the next action is the in-progress step')
  // Steps are per session: another session must not leak its steps in.
  const other = ownText(report('session-none-6666'))
  assert.doesNotMatch(other, /调查|实现/)
  assert.match(other, /本轮 AI 还没有记录步骤/)
})

test('the report explains where contract and arena records come from', () => {
  const page = ownText(expand(hooks().Report({ row: rows[SESSION], onBack: () => {} })))
  assert.match(page, /契约/)
  assert.match(page, /竞技记录/)
  assert.match(page, /竞技控制台/)
  assert.match(page, /人工决策（推荐）/)
  assert.match(page, /自动决策（需二次确认）/)
  assert.match(page, /只排名，不淘汰/)
  assert.match(page, /启动候选智能体/)
  assert.match(page, /coach_task_contract/, 'the exact tool to run is named')
  // Nothing may claim acceptance happened.
  assert.doesNotMatch(page, /验收通过[:：]|评审通过|已验收/)
})

test('the report shows the contract and arena record once the Host has them', () => {
  const withRecord = {
    ...rows[SESSION],
    projectionValues: {
      ...rows[SESSION].projectionValues,
      coachTask: {
        contract: { id: 'coach-feature-x', category: 'feature', categoryLabel: '写功能', stages: [{ order: 1, title: '仓库探索' }, { order: 2, title: '实现功能' }], gates: [{ id: 'context-understood', title: '上下文理解', evidence: '探索记录' }], acceptance: ['能用证据复核'] },
        arena: { status: 'decided', rounds: 2, bestAgent: '甲', bestScore: 88, decidedAt: 2, eliminated: 1, mutations: 1, judgeMode: 'strong-model', note: null },
        updatedSeq: 12,
      },
    },
  }
  const page = ownText(expand(hooks().Report({ row: withRecord, onBack: () => {} })))
  assert.match(page, /写功能/, 'the contract category is shown')
  assert.match(page, /仓库探索/, 'contract stages are shown')
  assert.match(page, /context-understood/, 'gate ids are shown')
  assert.match(page, /探索记录/, 'the required evidence per gate is shown')
  assert.match(page, /胜者「甲」/, 'the decided winner is shown')
  assert.match(page, /裁判/, 'the judge mode is shown so a local score cannot pass as a judged one')
})

test('the report displays stage evidence and actual source without claiming independent acceptance', () => {
  const contract = buildTaskContract({ goal: 'Stage UI fixture', category: 'feature' })
  const state = { contract: coachRecordOf(contract).contract, review: null, arena: null }
  const checked = createStageReport(state, { contractHash: contract.integrity.hash, stageId: contract.stages[0].id, status: 'reported', note: 'Stage execution fixture', evidenceRef: 'fixture://stage-ui' }, SESSION)
  state.stageReports = [{ ...checked.report, source: { toolName: 'coach_stage_report', callId: 'fixture-stage-call', callSeq: 3, resultSeq: 4 } }]
  state.stageState = stageStateOf(state)
  const row = { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, coachTask: state } }
  const page = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /阶段执行记录/)
  assert.match(page, /feature-stage-1/)
  assert.match(page, /已报告，待核验/)
  assert.match(page, /fixture:\/\/stage-ui/)
  assert.match(page, /fixture-stage-call/)
  assert.match(page, /事件 #4/)
  assert.match(page, /非独立验收/)
  assert.doesNotMatch(page, /Gate记录状态：结构检查通过/)
})

test('without a coach record the report says so instead of inventing one', () => {
  const page = ownText(expand(hooks().Report({ row: rows[SESSION], onBack: () => {} })))
  assert.match(page, /尚未生成/, 'no contract is claimed to exist')
  assert.match(page, /尚未运行/, 'no arena run is claimed to exist')
  assert.match(page, /候选方案/, 'empty arena still explains candidate intake')
  assert.match(page, /裁判模型/, 'empty arena still explains judge requirement')
  assert.match(page, /人工审核/, 'empty arena still exposes the human review stage')
  // No winner may be named; the only mention of 胜者 is the explanation that a
  // run without a judge produces none.
  assert.doesNotMatch(page, /胜者「/)
  assert.doesNotMatch(page, /验收通过[:：]|已验收/)
})

test('a degraded arena record never reads as a winner', () => {
  const degraded = {
    ...rows[SESSION],
    projectionValues: {
      ...rows[SESSION].projectionValues,
      coachTask: { contract: null, arena: { status: 'degraded', rounds: 1, bestAgent: null, bestScore: null, decidedAt: null, eliminated: 0, mutations: 0, judgeMode: 'deterministic', note: '裁判未给有效评分' }, updatedSeq: 3 },
    },
  }
  const page = ownText(expand(hooks().Report({ row: degraded, onBack: () => {} })))
  assert.match(page, /degraded/)
  assert.match(page, /未淘汰、未产生胜者/)
  assert.doesNotMatch(page, /胜者「/)
})

test('clicking the session name opens that conversation', () => {
  const openedSessions = []
  // The report is reached by clicking a row; render it directly with the same
  // navigation callback the panel passes in, then run its handlers like renderSlot does.
  const handlers = []
  const report = expand(hooks().Report({ row: rows[SESSION], onBack: () => {}, onOpen: (id) => openedSessions.push(id) }), handlers)
  const link = nodes(report).find((node) => node.props.className === 'aac-link')
  assert.ok(link, 'the session line is clickable')
  assert.match(ownText(link), new RegExp(SESSION), 'it names the exact session')
  for (const { key, value } of handlers) assert.doesNotThrow(() => value({}), `handler ${key} threw`)
  assert.deepEqual(openedSessions, [SESSION], 'clicking must open exactly that session')
})

test('the decision chain shows judge and human choices with their reasons', () => {
  const withDecisions = {
    ...rows[SESSION],
    projectionValues: {
      ...rows[SESSION].projectionValues,
      coachTask: {
        contract: null,
        arena: { status: 'decided', rounds: 2, bestAgent: '甲', bestScore: 88, decidedAt: 2, eliminated: 1, mutations: 1, judgeMode: 'strong-model', note: null },
        decisions: [
          { at: 1, kind: 'judge', agent: '甲', reason: '本轮进入前 1，保留', thinking: 'strong-model：correctness=88 safety=90', score: 88, tokens: null },
          { at: 1, kind: 'spawn', agent: 'g2-mutant-1', reason: '基于 甲 生成变异：补充失败场景', thinking: null, score: null, tokens: null },
          { at: 0, kind: 'human', agent: '甲', reason: '我选甲，因为它考虑了回滚', thinking: '比较了两者的回滚与审计', score: 92, tokens: null },
        ],
        agents: [
          { id: '甲', parentId: null, role: '初始候选', status: 'done', note: null },
          { id: 'g2-mutant-1', parentId: '甲', role: '第 1 代变异体', status: 'active', note: '补充失败场景' },
        ],
        metrics: { tokens: null, judgeCalls: 1, rounds: 2 },
        updatedSeq: 20,
      },
    },
  }
  const page = ownText(expand(hooks().Report({ row: withDecisions, onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /抉择链路/, 'the chain has its own section')
  assert.match(page, /裁判判定：甲/, 'a judge decision is shown')
  assert.match(page, /本轮进入前 1，保留/, 'its reason is shown')
  assert.match(page, /思路：strong-model/, 'its thinking is shown')
  assert.match(page, /人工抉择：甲/, 'a human decision is shown distinctly')
  assert.match(page, /我选甲，因为它考虑了回滚/, 'the human reason is kept')
  assert.match(page, /历史变异声明（非运行回执）：g2-mutant-1/, 'legacy text mutation is not misrepresented as a real agent execution')
  assert.match(page, /候选文本记录（历史运行未归属）/, 'legacy text lineage stays visible and is explicitly unscoped')
  assert.match(page, /父代 甲/, 'a child names its parent')
  assert.match(page, /被采纳/, 'the accepted agent is marked')
  assert.match(page, /token 未提供/, 'an unavailable token count is stated, not guessed')
})

test('without decisions the chain says so', () => {
  const page = ownText(expand(hooks().Report({ row: rows[SESSION], onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /还没有抉择记录/)
  assert.match(page, /coach_record_decision/, 'it names the tool that records one')
})

test('the header button switches the main column to this panel', () => {
  const { renderSlot, selectedPanels } = load()
  renderSlot(HEADER, { sessionId: SESSION })
  assert.deepEqual(selectedPanels, ['ai-agent-coach'], 'clicking must select the coach panel and nothing else')
})

test('opening coach from a session header shows exactly that session report', () => {
  const app = load()
  app.renderSlot(HEADER, { sessionId: SESSION })
  const report = ownText(app.renderSlot(MAIN))
  assert.match(report, /会话整体报告/)
  assert.match(report, new RegExp(`Session ${SESSION}`))
  assert.match(report, /修复会话联动/)
  assert.doesNotMatch(report, /Session session-none-6666/)
})

test('switching root sessions updates the coach target without leaking progress', () => {
  const app = load()
  app.renderSlot(HEADER, { sessionId: SESSION })
  assert.match(ownText(app.renderSlot(MAIN)), /调查/)
  app.renderSlot(HEADER, { sessionId: 'session-none-6666' })
  const report = ownText(app.renderSlot(MAIN))
  assert.match(report, /Session session-none-6666/)
  assert.doesNotMatch(report, /Session session-aaaa-1111|AI 报告：进行中/)
  assert.match(report, /本轮 AI 还没有记录步骤/)
})

test('a newly selected blank session remains visible after mainView is released', () => {
  const app = load()
  // The list row deliberately has no retainedBy.mainView entry: changing panels
  // can release the Conversation's owner before the Coach renders.
  app.renderSlot(HEADER, { sessionId: 'session-blank-4444' })
  const report = ownText(app.renderSlot(MAIN))
  assert.match(report, /会话整体报告/)
  assert.match(report, /Session session-blank-4444/)
  assert.match(report, /待办尚未同步/)
  assert.doesNotMatch(report, /Session session-blankcurrent-7777/)
})

test('unknown and child session headers cannot redirect the coach report', () => {
  const app = load()
  app.renderSlot(HEADER, { sessionId: SESSION })
  app.renderSlot(HEADER, { sessionId: CHILD })
  app.renderSlot(HEADER, { sessionId: 'session-unknown-9999' })
  assert.match(ownText(app.renderSlot(MAIN)), new RegExp(`Session ${SESSION}`))
  assert.deepEqual(app.selectedPanels, ['ai-agent-coach'])
})

test('the header button is absent inside subagent sessions and unknown ids', () => {
  const { renderSlot } = load()
  assert.equal(renderSlot(HEADER, { sessionId: CHILD }), null)
  assert.equal(renderSlot(HEADER, { sessionId: 'session-unknown-9999' }), null)
})

test('without the Host hooks the panel degrades instead of crashing', () => {
  const { renderSlot } = load({ withHooks: false, withLayout: false })
  assert.match(ownText(renderSlot(MAIN)), /会话数据未就绪/)
  assert.doesNotThrow(() => renderSlot(HEADER, { sessionId: SESSION }))
})

test('the plugin never sends, never writes a draft and stores nothing locally', () => {
  assert.doesNotMatch(source, /\.submit\(/, 'nothing may send a message on the user behalf')
  assert.doesNotMatch(source, /setDraft\(/)
  assert.doesNotMatch(source, /insertText\(/)
  assert.doesNotMatch(source, /localStorage/)
  assert.doesNotMatch(source, /AI 教练已自动绑定/)
  // Services that do not exist in the client catalog must not be referenced.
  assert.doesNotMatch(source, /sidebarRightTabs/)
  assert.doesNotMatch(source, /openTab\(/)
})

test('the header button uses the injected layout service', () => {
  const { renderSlot, selectedPanels } = load()
  renderSlot(HEADER, { sessionId: SESSION })
  // A click must reach ctx.layout.selectPanel: the previous version only tried
  // ctx.get('layout'), which returns nothing for an injected service, so the
  // button rendered and did nothing.
  assert.deepEqual(selectedPanels, ['ai-agent-coach'])
})

test('the client declares the services it actually uses', () => {
  assert.match(source, /const inject = \['slots', 'layout', 'uiWorkspace', 'sessions'\]/, 'injected services must be declared')
  assert.match(source, /ctx\?\.layout/)
  assert.match(source, /ctx\?\.uiWorkspace/)
})

test('the report has exactly one back control', () => {
  const handlers = []
  const report = expand(hooks().Report({ row: rows[SESSION], onBack: () => {}, onOpen: () => {} }), handlers)
  const backs = nodes(report).filter((node) => node.props.className === 'aac-btn' && /返回大盘/.test(ownText(node)))
  assert.equal(backs.length, 0, 'the header owns the only back control on the report page')
})
test('the judging card lists the candidates of this run and offers pick/retire', () => {
  const decisions = [
    { at: 1, kind: 'judge', agent: '甲', reason: '本轮进入前 1，保留', thinking: 'safety=100', score: 100, tokens: null },
    { at: 1, kind: 'judge', agent: '乙', reason: '排名靠后淘汰', thinking: 'safety=0', score: 0, tokens: null },
    { at: 1, kind: 'spawn', agent: 'g2-mutant-1', reason: '基于 a 生成变异', thinking: null, score: null, tokens: null },
  ]
  const view = expand(hooks().LegacyJudgingCard({ arena: { status: 'decided' }, decisions: decisions.map((item) => ({ ...item, run: 1 })) }))
  const page = ownText(view)
  assert.match(page, /人工评判/)
  assert.match(page, /甲/)
  assert.match(page, /乙/)
  assert.doesNotMatch(page, /g2-mutant-1/, 'a mutation is not a judged candidate')
  const buttons = nodes(view).filter((node) => node.props.className === 'aac-btn').map((node) => ownText(node))
  assert.ok(buttons.some((label) => /选它：甲/.test(label)), 'the owner can pick a candidate')
  assert.ok(buttons.some((label) => /淘汰：乙/.test(label)), 'the owner can retire a candidate')
  // The copy is the only action: nothing may claim it already recorded the choice.
  assert.doesNotMatch(page, /已记录|已保存/)
})

test('the judging card says so when no candidate exists yet', () => {
  const page = ownText(expand(hooks().LegacyJudgingCard({ arena: null, decisions: [] })))
  assert.match(page, /没有候选可评判/)
  assert.match(page, /先跑一次竞技/)
})

test('a run without an adoptable winner is flagged in the judging card', () => {
  const decisions = [{ at: 1, kind: 'judge', agent: '甲', reason: '保留', thinking: null, score: 90, tokens: null, run: 1 }]
  const page = ownText(expand(hooks().LegacyJudgingCard({ arena: { status: 'degraded' }, decisions })))
  assert.match(page, /没有产生可采用胜者/)
  assert.match(page, /仍要通过独立 Gate/)
})
test('the real judging card treats missing complete run as read-only', () => {
  const page = ownText(expand(hooks().JudgingCard({ run: null, sessionId: SESSION, coach: null, sessions: null })))
  assert.match(page, /缺少完整场次，仅读/)
  assert.match(page, /历史记录只读/)
  assert.doesNotMatch(page, /已保存人工评判/)
})

test('the real judging card only offers the chosen run candidate versions and remains locked', () => {
  const run = { runId: 'run-b', integrity: { hash: 'a'.repeat(64) }, contractHash: 'b'.repeat(64), history: [{ candidates: [
    { id: 'b-one', agent: '同名', versionHash: 'c'.repeat(64) }, { id: 'b-two', agent: '同名', versionHash: 'd'.repeat(64) },
  ] }] }
  const view = expand(hooks().JudgingCard({ run, sessionId: SESSION, coach: { humanJudgments: [] }, sessions: {} }))
  const options = nodes(view).filter(node => node.type === 'option').map(node => ({ value: node.props.value, text: ownText(node) }))
  assert.ok(options.some(item => item.value === JSON.stringify(['b-one', 'c'.repeat(64)])))
  assert.ok(options.some(item => item.value === JSON.stringify(['b-two', 'd'.repeat(64)])))
  assert.ok(!options.some(item => /旧场次/.test(item.text)))
  const button = nodes(view).find(node => node.type === 'button' && /评判入口暂不可用/.test(ownText(node)))
  assert.equal(button.props.disabled, true)
})

test('the report states what it actually read from the projection', () => {
  const withRecord = {
    ...rows[SESSION],
    projectionValues: {
      ...rows[SESSION].projectionValues,
      coachTask: {
        contract: { id: 'c', category: 'feature', categoryLabel: '写功能', stages: [{ order: 1, title: '探索' }], gates: [{ id: 'g', title: 'G', evidence: 'E' }], acceptance: ['a'] },
        arena: { status: 'decided', rounds: 1, bestAgent: '甲', bestScore: 90, decidedAt: 1, eliminated: 1, mutations: 0, judgeMode: 'strong-model', note: null, judgedBy: 'judge', directionOnly: false, hardGate: null },
        decisions: [{ at: 1, kind: 'judge', agent: '甲', reason: 'r', thinking: null, score: 90, tokens: null }],
        agents: [], metrics: null, updatedSeq: 5,
      },
    },
  }
  const page = ownText(expand(hooks().Report({ row: withRecord, onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /数据来源：本会话投影/)
  assert.match(page, /契约 1 阶段\/1 Gate/)
  assert.match(page, /竞技 decided/)
  assert.match(page, /抉择 1 条/)

  // Without a record it must say "无"/0 instead of leaving the reader guessing.
  const empty = ownText(expand(hooks().Report({ row: rows[SESSION], onBack: () => {}, onOpen: () => {} })))
  assert.match(empty, /契约 无/)
  assert.match(empty, /竞技 无/)
  assert.match(empty, /抉择 0 条/)
})
test('the session goal is read from the real projection shape', () => {
  // The wire value is {goal:{objective}}: reading only `goal.objective` left the
  // report titled with the session name instead of the goal.
  const shapes = [
    { goal: { goal: { objective: '形状一：wire 视图' } } },
    { goal: { current: { goal: { objective: '形状二：宿主状态' } } } },
    { goal: { objective: '形状三：扁平' } },
    { goal: '形状四：直接字符串' },
  ]
  for (const shape of shapes) {
    const row = { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, ...shape } }
    const facts = hooks().sessionFacts(row)
    assert.ok(facts.goal.startsWith('形状'), `expected a goal for ${JSON.stringify(shape)}, got "${facts.goal}"`)
  }
  // No goal at all must yield an empty string, not "[object Object]".
  const none = hooks().sessionFacts({ ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, goal: null } })
  assert.equal(none.goal, '')
})
test('candidates from different arena runs are never ranked together', () => {
  // The panel used to merge every run: a 39 from a no-judge round competed with a
  // 100 from a judged round, which is a comparison that never happened.
  const decisions = [
    { at: 1, kind: 'judge', agent: '旧方案', reason: '旧的一轮', thinking: null, score: 100, tokens: null, run: 111 },
    { at: 1, kind: 'judge', agent: '甲', reason: '新的一轮', thinking: null, score: 39, tokens: null, run: 222 },
    { at: 1, kind: 'judge', agent: '乙', reason: '新的一轮', thinking: null, score: 19, tokens: null, run: 222 },
  ]
  const view = expand(hooks().LegacyJudgingCard({ arena: { status: 'degraded' }, decisions }))
  const page = ownText(view)
  assert.match(page, /甲/)
  assert.match(page, /乙/)
  assert.doesNotMatch(page, /旧方案/, 'a candidate from an earlier run must not appear')
  const buttons = nodes(view).filter((node) => node.props.className === 'aac-btn').map((node) => ownText(node))
  assert.ok(buttons.some((label) => /选它：甲/.test(label)))
  assert.ok(!buttons.some((label) => /选它：旧方案/.test(label)))
})

test('the agent lineage lists only the latest run, without duplicates', () => {
  const agents = [
    { id: 'g2-mutant-1', parentId: 'a', role: '第 1 代变异体', status: 'active', note: '旧', run: 111 },
    { id: 'g2-mutant-1', parentId: 'a', role: '第 1 代变异体', status: 'active', note: '新', run: 222 },
    { id: 'a', parentId: null, role: '初始候选', status: 'done', note: null, run: 222 },
  ]
  const view = expand(hooks().DecisionsCard({ decisions: [], agents, metrics: null }))
  const page = ownText(view)
  assert.match(page, /最近一次竞技/)
  assert.doesNotMatch(page, /旧/, 'entries from an earlier run are dropped')
  const ids = nodes(view).filter((node) => node.props.className === 'aac-step-name').map((node) => ownText(node))
  assert.equal(ids.filter((id) => id === 'g2-mutant-1').length, 1, 'the same agent is not listed twice')
})

test('unscoped historical candidates cannot enter a scoped selection', () => {
  const decisions = [
    { kind: 'judge', agent: '旧数据', score: 100 },
    { kind: 'judge', agent: '当前候选', score: 50, run: 2 },
  ]
  const page = ownText(expand(hooks().LegacyJudgingCard({ arena: { status: 'decided' }, decisions })))
  assert.match(page, /当前候选/)
  assert.doesNotMatch(page, /旧数据/)
})

test('only historical candidates are retained as history, never ranked for selection', () => {
  const view = expand(hooks().LegacyJudgingCard({ arena: { status: 'degraded' }, decisions: [
    { kind: 'judge', agent: '旧数据', score: 100 },
  ] }))
  assert.match(ownText(view), /旧记录没有运行标识/)
  assert.equal(nodes(view).filter((node) => node.type === 'button').length, 0)
})

test('a reference-only latest run must not fall back to an earlier judged run', () => {
  const view = expand(hooks().LegacyJudgingCard({ arena: { status: 'degraded' }, decisions: [
    { kind: 'judge', agent: '旧胜者', score: 100, run: 1 },
    { kind: 'reference', agent: '本地参考', score: 39, run: 2 },
  ] }))
  assert.match(ownText(view), /最近一次竞技没有有效的裁判候选/)
  assert.doesNotMatch(ownText(view), /旧胜者/)
  assert.equal(nodes(view).filter((node) => node.type === 'button').length, 0)
})

test('lineage and counters distinguish scoped runs from historical entries', () => {
  const page = ownText(expand(hooks().DecisionsCard({
    decisions: [{ run: 1 }, { run: 2 }, {}],
    agents: [{ id: '旧谱系' }, { id: '当前谱系', run: 2 }],
    metrics: { rounds: 1, judgeCalls: 0, tokens: null },
  })))
  assert.match(page, /跨 2 次已标识竞技/)
  assert.match(page, /含历史未归属记录/)
  assert.match(page, /当前谱系/)
  assert.doesNotMatch(page, /旧谱系/)
})

function gateReviewRow(status = 'pass') {
  const c = buildTaskContract({ goal: 'Gate UI regression fixture', category: 'feature' })
  const evidence = c.gates.map(g => ({ gateId: g.id, status: status === 'invalid' ? 'unknown' : status, note: 'fixture proof', evidenceRef: 'fixture://gate', source: 'fixture source', command: 'fixture command' }))
  const report = reviewTaskContract(c, evidence)
  return { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, coachTask: { contract: coachRecordOf(c).contract, review: report, reviewIssue: null } } }
}

for (const [status, label] of [['pass', '结构检查通过'], ['fail', '结构检查失败'], ['blocked', '阻塞'], ['invalid', '无效']]) {
  test(`report and overview show actual Gate status ${status}`, () => {
    const row = gateReviewRow(status)
    const view = expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} }))
    assert.equal(ownText(byClass(view, 'aac-stat')[2]), `Gate记录 ${label}`)
    const page = ownText(view)
    assert.match(page, new RegExp(`Gate记录状态：${label}`))
    assert.match(page, /证据：fixture proof/)
    assert.match(page, /证据引用：fixture:\/\/gate/)
    assert.match(page, /来源：fixture source/)
    assert.match(page, /命令：fixture command/)
    const overview = ownText(expand(hooks().Overview({ rows: [row], ready: true, onOpen: () => {} })))
    assert.match(overview, new RegExp(`Gate记录：${label}`))
  })
}

test('caller-declared Gate references cannot become independent acceptance in either view', () => {
  const row = gateReviewRow('pass')
  const report = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  const overview = ownText(expand(hooks().Overview({ rows: [row], ready: true, onOpen: () => {} })))
  for (const page of [report, overview]) {
    assert.match(page, /结构检查通过/)
    assert.match(page, /独立验收：未验证/)
    assert.doesNotMatch(page, /独立验收[:： ]+(?:通过|已通过)/)
  }
})

test('no report means unsubmitted, while missing evidence means failure', () => {
  const row = gateReviewRow()
  row.projectionValues.coachTask.review = null
  const unsubmitted = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  assert.match(unsubmitted, /Gate记录状态：未提交/)
  const c = buildTaskContract({ goal: 'Gate UI missing evidence', category: 'feature' })
  row.projectionValues.coachTask = { contract: coachRecordOf(c).contract, review: reviewTaskContract(c, []) }
  const failed = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  assert.match(failed, /Gate记录状态：结构检查失败/)
  assert.match(failed, /证据：未提交与该 Gate 对应的证据/)
})

test('client rejects mismatching ID or full contract hash instead of showing pass', () => {
  for (const field of ['contractId', 'contractHash']) {
    const row = gateReviewRow()
    row.projectionValues.coachTask.review[field] = 'mismatch'
    const page = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
    assert.match(page, /Gate记录状态：无效/)
    assert.match(page, /报告与当前契约 ID 或完整性哈希不匹配/)
    assert.doesNotMatch(page, /fixture proof/)
    assert.doesNotMatch(page, /Gate记录状态：结构检查通过/)
  }
})

test('projection rejection is visible as invalid with its error', () => {
  const row = gateReviewRow()
  row.projectionValues.coachTask.review = null
  row.projectionValues.coachTask.reviewIssue = 'Gate 报告与当前完整契约哈希不匹配'
  const page = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /Gate记录状态：无效/)
  assert.match(page, /错误：Gate 报告与当前完整契约哈希不匹配/)
})

test('mixed Gate results show their own status, not the overall status', () => {
  const c = buildTaskContract({ goal: 'Mixed Gate UI fixture', category: 'feature' })
  const statuses = ['pass', 'fail', 'blocked', 'pass']
  const inputs = c.gates.map((gate, index) => ({ gateId: gate.id, status: statuses[index], note: `Gate fixture ${index}`, command: 'fixture command' }))
  const report = reviewTaskContract(c, inputs)
  const row = { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, coachTask: { contract: coachRecordOf(c).contract, review: report } } }
  const view = expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} }))
  assert.equal(ownText(byClass(view, 'aac-stat')[2]), 'Gate记录 阻塞')
  const gateRows = byClass(view, 'aac-step').filter(node => /context-understood|scope-controlled|behavior-correct|regression-covered/.test(textIn(node, 'aac-step-name')))
  assert.deepEqual(gateRows.map(node => textIn(node, 'aac-tag')), ['结构检查通过', '结构检查失败', '阻塞', '结构检查通过'])
})

test('claim-only evidence displays failure without fake proof links', () => {
  const c = buildTaskContract({ goal: 'Claim-only Gate UI fixture', category: 'feature' })
  const report = reviewTaskContract(c, c.gates.map(gate => ({ gateId: gate.id, status: 'pass', note: 'Only a claim' })))
  const row = { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, coachTask: { contract: coachRecordOf(c).contract, review: report } } }
  const page = ownText(expand(hooks().Report({ row, onBack: () => {}, onOpen: () => {} })))
  assert.match(page, /Gate记录状态：结构检查失败/)
  assert.match(page, /证据：Only a claim/)
  assert.doesNotMatch(page, /证据引用：/)
})

// A small controlled hook lifecycle: validates subscriptions and cleanup, not a
// screenshot or a claim that the real browser has already refreshed its bundle.
function hookRuntime() {
  const slots = []
  let cursor = 0
  let pending = []
  let dirty = false
  const react = {
    createElement: React.createElement,
    useState(initial) {
      const index = cursor++
      if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial }
      return [slots[index].value, (value) => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value; dirty = true }]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const prev = slots[index]
      if (!prev || deps.some((value, i) => value !== prev.deps[i])) pending.push(() => { prev?.cleanup?.(); slots[index] = { deps, cleanup: effect() } })
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      const index = cursor++
      slots[index]?.unsubscribe?.()
      slots[index] = { unsubscribe: subscribe(() => { dirty = true }) }
      return getSnapshot()
    },
  }
  return { react, render(fn) { cursor = 0; pending = []; dirty = false; const output = fn(); for (const effect of pending) effect(); return output }, dirty: () => dirty,
    dispose() { for (const slot of slots) { slot?.cleanup?.(); slot?.unsubscribe?.() } } }
}
test('a kept-mounted coach panel receives header navigation and can return to overview', () => {
  const runtime = hookRuntime()
  const app = load({ react: runtime.react })
  const element = app.slots.get(MAIN)({
    useSessions: selector => selector({ ids: Object.keys(rows), byId: rows, phase: 'ready' }),
    useWorkspaces: selector => selector({ phase: 'ready', archivedSessionIds: ['session-archived-3333'] }),
  })
  const render = () => runtime.render(() => element.type(element.props))
  assert.match(ownText(render()), /AI 教练 · 会话总览/)
  app.renderSlot(HEADER, { sessionId: SESSION })
  assert.equal(runtime.dirty(), true, 'header selection must notify an already mounted panel')
  const report = render()
  assert.match(ownText(report), /会话整体报告/)
  assert.equal(nodes(report).find(node => node.type === hooks().LiveReport).props.row.id, SESSION)
  const handlers = []
  // Expand only the already-rendered header/back control; its real click resets selection.
  expand(nodes(report).find(node => node.type === 'header'), handlers)
  handlers.find(handler => handler.key === 'onClick').value()
  assert.equal(runtime.dirty(), true)
  assert.match(ownText(render()), /AI 教练 · 会话总览/)
  runtime.dispose()
})

function liveFace(initial) {
  let value = initial
  const listeners = new Set()
  return { getSnapshot: () => value, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    set(next) { value = next; for (const fn of listeners) fn() }, listenerCount: () => listeners.size }
}

 test('an open report updates fail to pass from live faces without reopening', async () => {
  const runtime = hookRuntime()
  const row = gateReviewRow('fail')
  const faces = { coachTask: liveFace({ ...row.projectionValues.coachTask, updatedSeq: 7395 }), goal: liveFace({ goal: { objective: 'Live Gate goal' } }), todos: liveFace([{ content: 'Live step', status: 'in_progress' }]) }
  let retained = 0
  let released = 0
  let initialReads = 0
  const sessions = { refreshProjections(id) { assert.equal(id, SESSION); initialReads++; return Promise.resolve() }, retain(id, options) {
    assert.equal(id, SESSION)
    assert.equal(options.source, 'controllerOperation')
    retained++
    return { ready: Promise.resolve({ session: { projections: { faceOf: (key) => faces[key] } } }), release() { released++ } }
  } }
  load({ react: runtime.react, sessions })
  const render = () => runtime.render(() => hooks().LiveReport({ row, onBack: () => {}, onOpen: () => {} }))
  render()
  await new Promise(resolve => setImmediate(resolve))
  let view = render()
  assert.match(ownText(expand(view)), /Gate记录状态：结构检查失败/)
  const c = buildTaskContract({ goal: 'Gate UI regression fixture', category: 'feature' })
  const report = reviewTaskContract(c, c.gates.map(gate => ({ gateId: gate.id, status: 'pass', note: 'Live updated proof', evidenceRef: 'fixture://live' })))
  faces.coachTask.set({ ...row.projectionValues.coachTask, review: report, updatedSeq: 7441 })
  faces.todos.set([{ content: 'Live step', status: 'completed' }])
  assert.equal(runtime.dirty(), true, 'the live update notified the mounted hook')
  view = render()
  const page = ownText(expand(view))
  assert.match(page, /Gate记录状态：结构检查通过 · 4\/4 通过/)
  assert.match(page, /Live updated proof/)
  assert.match(page, /记录事件 #7441/)
  assert.match(page, /Live Gate goal/)
  assert.equal(retained, 1, 'no navigation, polling or re-retain was needed')
  assert.equal(initialReads, 1, 'only one initial read was needed; subsequent updates came from subscriptions')
  assert.equal(row.projectionValues.coachTask.review.status, 'fail', 'the list row remained stale throughout')
  runtime.dispose()
  assert.equal(released, 1)
  assert.ok(Object.values(faces).every(face => face.listenerCount() === 0))
})

 test('authoritative live null clears stale list projections', async () => {
  const runtime = hookRuntime()
  const row = gateReviewRow('pass')
  const faces = Object.fromEntries(['coachTask', 'goal', 'todos'].map(key => [key, liveFace(null)]))
  const sessions = { retain() { return { ready: Promise.resolve({ session: { projections: { faceOf: key => faces[key] } } }), release() {} } } }
  load({ react: runtime.react, sessions })
  const render = () => runtime.render(() => hooks().LiveReport({ row, onBack: () => {}, onOpen: () => {} }))
  render(); await new Promise(resolve => setImmediate(resolve))
  const page = ownText(expand(render()))
  assert.match(page, /Gate记录 未提交/)
  assert.match(page, /本轮未列出待办/)
  assert.doesNotMatch(page, /Gate记录状态：结构检查通过/)
  runtime.dispose()
})

 test('leaving before session readiness releases once and ignores late data', async () => {
  load()
  let resolve
  const ready = new Promise(done => { resolve = done })
  let released = 0
  let published = 0
  const stop = hooks().observeProjectionSources({ retain() { return { ready, release() { released++ } } } }, SESSION, () => { published++ }, () => { published++ })
  stop()
  resolve({ session: { projections: { faceOf: () => liveFace(null) } } })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(released, 1)
  assert.equal(published, 0)
})

 test('live acquisition failure is reported instead of silently claiming freshness', async () => {
  const runtime = hookRuntime()
  const sessions = { retain() { return { ready: Promise.reject(new Error('Fixture connection failure')), release() {} } } }
  load({ react: runtime.react, sessions })
  const row = gateReviewRow('fail')
  const render = () => runtime.render(() => hooks().LiveReport({ row, onBack: () => {}, onOpen: () => {} }))
  render(); await new Promise(resolve => setImmediate(resolve))
  const page = ownText(expand(render()))
  assert.match(page, /实时同步失败：Fixture connection failure/)
  assert.doesNotMatch(page, /实时投影已订阅/)
  runtime.dispose()
})

async function traceUiRun(runId, output = 'Original candidate with <script>not executable</script>') {
  const contract = buildTaskContract({ goal: 'Trace UI fixture', category: 'feature' })
  const input = { goal: contract.goal, contract, runId, candidates: [{ id: 'a', agent: 'A', output, evidence: ['fixture://source-a'] }, { id: 'b', agent: 'B', output: 'B alternative', evidence: [] }], judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const llm = { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    if (payload.winner) { yield { type: 'text-delta', text: JSON.stringify({ offspring: [] }) }; return }
    const [x, y] = payload.candidates
    yield { type: 'text-delta', text: JSON.stringify({ winner: x.id, reason: `Exact raw reason for ${x.output}`, citations: [x.output, y.output], dimensions: Object.fromEntries(['safety', 'correctness', 'evidence', 'completeness', 'clarity'].map(key => [key, x.id])) }) }
  } }
  return createArenaRun(await runEvolutionArena(input, llm), input)
}

 test('run details show exact original text, full hashes, pair quotes and reasons', async () => {
  load()
  const run = await traceUiRun('details')
  const view = expand(hooks().ArenaRunCard({ run }))
  const page = ownText(view)
  assert.match(page, /完整场次与裁判依据/)
  assert.ok(page.includes(run.initialCandidates[0].versionHash))
  assert.match(page, /Exact raw reason/)
  assert.match(page, /来源 a/)
  assert.match(page, /原始回复 1/)
  assert.match(page, /没有启动学员/)
  assert.match(page, /证据声明（不等于已核验）/)
  assert.equal(nodes(view).filter(node => node.type === 'script').length, 0)
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/)
})

 test('historical selection changes the whole displayed run without mixing candidate versions', async () => {
  const runtime = hookRuntime()
  load({ react: runtime.react })
  const old = await traceUiRun('old-run', 'Old original only')
  const current = await traceUiRun('new-run', 'New original only')
  const row = { ...rows[SESSION], projectionValues: { ...rows[SESSION].projectionValues, coachTask: { runs: [old, current] } } }
  const render = () => runtime.render(() => hooks().Report({ row, onBack: () => {}, onOpen: () => {} }))
  const initial = render()
  const currentCard = initial.props.children.find(child => child?.type === hooks().ArenaRunCard)
  assert.equal(currentCard.props.run.runId, 'new-run')
  const history = initial.props.children.find(child => child?.type === hooks().RunHistoryCard)
  const historyTree = hooks().RunHistoryCard(history.props)
  const oldButton = nodes(historyTree).find(node => node.type === 'button' && node.props.key === 'old-run')
  oldButton.props.onClick()
  const selected = render()
  const selectedCard = selected.props.children.find(child => child?.type === hooks().ArenaRunCard)
  assert.equal(selectedCard.props.run.runId, 'old-run')
  const page = ownText(expand(selected))
  assert.match(page, /Old original only/)
  assert.doesNotMatch(page, /New original only/)
  assert.match(page, /场次：old-run/)
  assert.equal(hooks().selectArenaRun([old, current], 'removed-id').runId, 'new-run')
  runtime.dispose()
})

 test('legacy snapshots are not invented as complete historical runs', () => {
  load()
  assert.equal(hooks().selectArenaRun(undefined, null), null)
  assert.equal(hooks().RunHistoryCard({ runs: [], selected: null, onSelect: () => {} }), null)
  assert.equal(hooks().ArenaRunCard({ run: null }), null)
})
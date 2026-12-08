// The session task reader: what one session is working on, derived only from the
// Host's projection registry, plus the coaching rule shared with the sidebar.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSessionTask, nextStepFrom } from '../lib/index.js'

const session = { id: 'session-1' }
// Minimal stand-in for ctx.sessionProjections: stateOf(session, key) -> state.
const projectionsWith = (states) => ({ stateOf: (_session, key) => states[key] })
const todo = (content, status) => ({ content, status })

test('a session with a goal and an in-progress step reports its own task', () => {
  const task = readSessionTask({
    session,
    projections: projectionsWith({
      goal: { objective: '为登录接口增加超时重试', phase: 'active' },
      todos: [todo('写验收标准', 'completed'), todo('实现重试', 'in_progress')],
    }),
  })
  assert.equal(task.status, 'ready')
  assert.equal(task.sessionId, 'session-1')
  assert.equal(task.goal, '为登录接口增加超时重试')
  assert.equal(task.goalPhase, 'active')
  assert.equal(task.contract.category, 'feature')
  assert.equal(task.contract.stages.length, 5)
  assert.equal(task.contract.gates.length, 4)
  assert.equal(task.progress.total, 2)
  assert.equal(task.progress.reportedDone, 1)
  assert.equal(task.progress.verified, false)
  assert.equal(task.nextStep.kind, 'continue')
  assert.equal(task.nextStep.text, '实现重试')
})

test('two sessions never share a task', () => {
  const a = readSessionTask({ session: { id: 'a' }, projections: projectionsWith({ goal: { objective: '任务甲' }, todos: null }) })
  const b = readSessionTask({ session: { id: 'b' }, projections: projectionsWith({ goal: { objective: '任务乙' }, todos: null }) })
  assert.equal(a.sessionId, 'a'); assert.equal(a.goal, '任务甲')
  assert.equal(b.sessionId, 'b'); assert.equal(b.goal, '任务乙')
  assert.notEqual(a.contract.id, b.contract.id)
})

test('a session without a goal is reported as such, not given an invented one', () => {
  const task = readSessionTask({ session, projections: projectionsWith({ goal: undefined, todos: null }) })
  assert.equal(task.status, 'no-goal')
  assert.equal(task.goal, '')
  assert.equal(task.nextStep.kind, 'goal')
  assert.match(task.note, /先写下要完成的目标/)
})

test('progress distinguishes "no steps this turn" from "not synced"', () => {
  const none = readSessionTask({ session, projections: projectionsWith({ goal: { objective: '任务' }, todos: null }) })
  assert.equal(none.progress.state, 'none')
  assert.equal(none.nextStep.kind, 'plan')
  const unsynced = readSessionTask({ session, projections: projectionsWith({ goal: { objective: '任务' } }) })
  assert.equal(unsynced.progress.state, 'unloaded')
  assert.equal(unsynced.nextStep.kind, 'unknown')
})

test('all steps reported done asks for evidence instead of declaring success', () => {
  const task = readSessionTask({ session, projections: projectionsWith({ goal: { objective: '任务' }, todos: [todo('甲', 'completed'), todo('乙', 'completed')] }) })
  assert.equal(task.nextStep.kind, 'review')
  assert.match(task.completionHint, /完成报告本身不构成通过/)
  assert.equal(task.progress.verified, false)
})

test('malformed todo entries are dropped rather than trusted', () => {
  const task = readSessionTask({ session, projections: projectionsWith({ goal: { objective: '任务' }, todos: [null, { content: '  ', status: 'completed' }, todo('有效步骤', 'pending')] }) })
  assert.equal(task.progress.total, 1)
  assert.equal(task.nextStep.kind, 'start')
  assert.equal(task.nextStep.text, '有效步骤')
})

test('a blank step alone is no step at all, even if it claims to be in progress', () => {
  const task = readSessionTask({ session, projections: projectionsWith({ goal: { objective: '任务' }, todos: [{ content: '   ', status: 'in_progress' }] }) })
  assert.equal(task.progress.total, 0, 'a step without text must not count as progress')
  assert.equal(task.progress.reportedDone, 0)
  assert.equal(task.nextStep.kind, 'plan', 'nothing is in progress, so the advice is to plan')
})

test('missing session or projection service is blocked with a reason', () => {
  assert.equal(readSessionTask({}).status, 'blocked')
  assert.match(readSessionTask({ session }).blockedReason, /未提供会话投影服务/)
  assert.equal(readSessionTask({ session, projections: {} }).status, 'blocked')
})

test('the coaching rule answers every state the session can be in', () => {
  assert.equal(nextStepFrom(undefined, 'g').kind, 'unknown')
  assert.equal(nextStepFrom(null, '').kind, 'goal')
  assert.equal(nextStepFrom(null, 'g').kind, 'plan')
  assert.equal(nextStepFrom([], 'g').kind, 'plan')
  assert.equal(nextStepFrom([todo('甲', 'in_progress')], 'g').kind, 'continue')
  assert.equal(nextStepFrom([todo('甲', 'completed'), todo('乙', 'pending')], 'g').kind, 'start')
  assert.equal(nextStepFrom([todo('甲', 'completed')], 'g').kind, 'review')
  // A long goal is shortened in the suggested prompt but the advice stays specific.
  assert.ok(nextStepFrom(null, 'x'.repeat(200)).text.length < 120, 'the suggested prompt stays readable')
})

// The Host goal projection state is `{ current, seenGoalIds, failure }`. Reading
// `state.objective` made every session look goal-less, which broke the panel title
// and all coaching: this is the regression that actually happened in the running app.
test('the objective is read from the Host goal projection shape', () => {
  const projections = {
    stateOf: (_session, key) => key === 'goal'
      ? { current: { objective: '为分享链接增加过期校验' }, seenGoalIds: ['g1'], failure: null }
      : (key === 'todos' ? [{ content: '实现', status: 'in_progress' }] : undefined),
  }
  const task = readSessionTask({ session: { id: 'session-x' }, projections })
  assert.equal(task.status, 'ready')
  assert.equal(task.goal, '为分享链接增加过期校验')
  assert.equal(task.nextStep.text, '实现')
})

test('a raw wire-shaped goal value is still accepted', () => {
  const projections = { stateOf: (_session, key) => (key === 'goal' ? { objective: '直接形状的目标' } : null) }
  assert.equal(readSessionTask({ session: { id: 'session-y' }, projections }).goal, '直接形状的目标')
})

test('a session with no goal is reported as such, not as a read failure', () => {
  const projections = { stateOf: () => ({ current: null, seenGoalIds: [], failure: null }) }
  const task = readSessionTask({ session: { id: 'session-z' }, projections })
  assert.equal(task.status, 'no-goal')
})
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initCoachSession, applyCoachSessionEvent, coachSessionView, foldCoachSession } from '../lib/session-projection.js'

const header = (id, extra = {}) => ({ id, ...extra })
const user = (seq, text) => ({ type: 'user/message', seq, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] } })
const call = (seq, id, todos) => ({ type: 'tool/call', seq, data: { name: 'todo_write', callId: id, arguments: JSON.stringify({ todos }) } })
const result = (seq, id, isError = false) => ({ type: 'tool/result', seq, data: { message: { toolCallId: id, isError } } })
const items = [{ content: '调查', status: 'completed' }, { content: '实现', status: 'in_progress' }]

test('identity is stable and session-isolated; child or missing id omitted', () => {
  const a = foldCoachSession(header('session-a'), 0, [user(1, '修复 A')])
  const b = foldCoachSession(header('session-b'), 0, [user(1, '修复 B')])
  assert.notEqual(a.id, b.id)
  assert.equal(a.goal, '修复 A'); assert.equal(b.goal, '修复 B')
  assert.equal(initCoachSession(header(''), 0), null)
  assert.equal(initCoachSession(header('child', { origin: 'subagent' }), 0), null)
  assert.equal(initCoachSession(header('fork', { parentSession: 'session-a', isSeeded: true })), null)
  assert.equal(initCoachSession(header('fork', { parentSession: 'session-a' }), -1), null)
  assert.deepEqual(foldCoachSession(header('session-a'), 0, [user(1, '修复 A')]), a)
})

test('only own user content sets goal, never inherited or legacy injected text', () => {
  const events = [user(1, '父会话内容'), user(2, 'AI 教练已自动绑定当前会话（wrong）'), user(3, '新目标')]
  const s = foldCoachSession(header('fork'), 2, events)
  assert.equal(s.goal, '新目标'); assert.deepEqual(s.goalRef, { sessionId: 'fork', seq: 3 })
})

test('durable todo/write updates the report, never claims independent verification', () => {
  const s = foldCoachSession(header('session-a'), 0, [{ type: 'turn/start', seq: 1 }, call(2, 'c1', items), { type: 'todo/write', seq: 3, data: { todos: items } }, result(4, 'c1')])
  assert.equal(coachSessionView(s).progress.reportedDone, 1)
  assert.equal(coachSessionView(s).progress.verified, false)
  assert.deepEqual(s.todoRef, { sessionId: 'session-a', seq: 3 })
  assert.equal(s.todoSource, 'todo/write')
})

test('successful call without durable todo/write is not treated as progress', () => {
  const s = foldCoachSession(header('session-a'), 0, [call(1, 'c1', items), result(2, 'c1')])
  assert.deepEqual(s.todos, [])
  assert.equal(s.todoRef, null)
})

test('interleaved calls do not override the last durable todo state', () => {
  const later = [{ content: '测试', status: 'pending' }]
  let s = foldCoachSession(header('session-a'), 0, [{ type: 'turn/start', seq: 1 }, call(2, 'one', items), call(3, 'two', later), { type: 'todo/write', seq: 4, data: { todos: later } }, result(5, 'one')])
  assert.deepEqual(s.todos, later)
  s = applyCoachSessionEvent(s, { type: 'todo/write', seq: 6, data: { todos: [{ content: 'x', status: 'bogus' }] } })
  assert.deepEqual(s.todos, [])
  assert.equal(s.incomplete, true)
})

test('todo lifecycle resets at turn start and accepts an empty committed list', () => {
  const events = [
    { type: 'turn/start', seq: 1 }, { type: 'todo/write', seq: 2, data: { todos: items } },
    { type: 'turn/end', seq: 3, data: { reason: { kind: 'completed' } } }, { type: 'turn/start', seq: 4 },
  ]
  let state = foldCoachSession(header('s'), 0, events)
  assert.deepEqual(state.todos, []); assert.equal(state.todoRef, null)
  state = applyCoachSessionEvent(state, { type: 'todo/write', seq: 5, data: { todos: [] } })
  assert.deepEqual(state.todos, []); assert.deepEqual(state.todoRef, { sessionId: 's', seq: 5 })
})

test('invalid todo data and detached views fail closed', () => {
  let state = foldCoachSession(header('s'), 0, [{ type: 'turn/start', seq: 1 }, { type: 'todo/write', seq: 2, data: { todos: items } }])
  const view = coachSessionView(state)
  view.todos[0].content = 'changed'
  assert.equal(state.todos[0].content, '调查')
  assert.equal(view.running, null)
  state = applyCoachSessionEvent(state, { type: 'todo/write', seq: 3, data: { todos: [items[0], items[0]] } })
  assert.equal(state.incomplete, true); assert.deepEqual(state.todos, [])
  state = applyCoachSessionEvent(state, { type: 'todo/write', seq: 4, data: { todos: [{ content: ' spaced ', status: 'pending' }] } })
  assert.equal(state.incomplete, true)
})

test('replacement redacts the former goal until surface reconstruction', () => {
  const replacement = { ...user(2, '新文本'), surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 } }
  const s = foldCoachSession(header('s'), 0, [user(1, '原始敏感文本'), replacement])
  assert.equal(s.goal, '')
  assert.equal(s.goalRef, null)
  assert.equal(s.goalRedacted, true)
})

test('special call ids cannot alias object prototype', () => {
  let s = foldCoachSession(header('s'), 0, [result(1, 'constructor'), result(2, 'toString')])
  assert.deepEqual(s.todos, [])
  s = applyCoachSessionEvent(s, call(3, '__proto__', items))
  s = applyCoachSessionEvent(s, result(4, '__proto__'))
  assert.deepEqual(s.todos, [])
  assert.equal(coachSessionView(s).progress.reportedDone, 0)
})

test('fold rejects invalid, duplicate, missing and out-of-order events', () => {
  assert.throws(() => foldCoachSession(header('s'), 0, null))
  assert.throws(() => foldCoachSession(header('s'), 0, [user(1, 'a'), user(3, 'b')]))
  assert.throws(() => foldCoachSession(header('s'), 0, [user(2, 'a'), user(1, 'b')]))
  assert.throws(() => foldCoachSession(header('s'), 0, [user(1, 'a'), user(1, 'b')]))
})

test('turn status preserves real failure reason and does not mark acceptance', () => {
  const s = foldCoachSession(header('s'), 0, [{ type: 'turn/start', seq: 1 }, { type: 'turn/end', seq: 2, data: { reason: { kind: 'blocked' } } }])
  assert.equal(s.running, false); assert.equal(s.lastTurnReason, 'blocked'); assert.equal(coachSessionView(s).progress.verified, false)
})

// Source authenticity fixtures: use the production reducer directly, without
// the positive-record fixture helper. No model or user data is accessed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { applyCoachSessionEvent as reduce, apply, buildTaskContract, coachRecordOf, coachRecordLine, coachTaskSchema } from '../lib/index.js'
const contract = buildTaskContract({ goal: 'Record source security fixture', category: 'feature' })
const record = coachRecordOf(contract)
const call = (id, name = 'coach_task_contract', seq = 1) => ({ type: 'tool/call', seq, data: { callId: id, name } })
const result = (id, value = record, seq = 2, meta = true) => ({ type: 'tool/result', seq, data: { ...(meta ? { meta: { coachRecord: value } } : {}), message: { role: 'tool', toolCallId: id, source: { kind: 'tool', callId: id }, content: [{ type: 'text', text: meta ? 'truncated' : coachRecordLine(value) }] } } })
const start = () => reduce(null, call('valid'))

for (const meta of [true, false]) test(`a committed coach call/result accepts ${meta ? 'meta' : 'text'} only with matching Host identity`, () => {
  const state = reduce(start(), result('valid', record, 2, meta))
  assert.equal(state.contract.contractHash, contract.integrity.hash)
  assert.deepEqual(state.recordSource, { toolName: 'coach_task_contract', callId: 'valid', callSeq: 1, resultSeq: 2 })
  assert.equal(state.pendingCoachCalls.length, 0)
  assert.ok(coachTaskSchema.safeParse(state).success)
})
 test('unrelated read output cannot forge contracts through meta or marker text', () => {
  for (const meta of [true, false]) {
    const state = reduce(reduce(null, call('read', 'read')), result('read', record, 2, meta))
    assert.equal(state.contract, null)
    assert.equal(state.diagnostics.lastKind, 'untrusted-record')
    assert.match(state.diagnostics.lastRejected, /没有可配对/)
  }
})
 test('self-declared metadata tool names do not substitute for a committed call', () => {
  const event = result('missing')
  event.data.meta.toolName = 'coach_task_contract'
  const state = reduce(null, event)
  assert.equal(state.contract, null)
  assert.equal(state.recordSource, undefined)
})
 test('an allowed tool cannot write another tool kind or erase existing valid content', () => {
  const good = reduce(start(), result('valid'))
  const wrong = { kind: 'arena', arena: { status: 'decided' } }
  const state = reduce(reduce(good, call('wrong', 'coach_task_contract', 3)), result('wrong', wrong, 4))
  assert.deepEqual(state.contract, good.contract)
  assert.equal(state.arena, null)
  assert.match(state.diagnostics.lastRejected, /不能写入这种记录/)
  assert.deepEqual(state.recordSource, good.recordSource)
})
 test('duplicate results cannot append duplicate decisions', () => {
  const decision = { kind: 'decision', decision: { at: 0, kind: 'human', agent: 'fixture', reason: 'fixture declaration only', thinking: null, score: null, tokens: null } }
  const event = result('decision', decision, 2)
  const first = reduce(reduce(null, call('decision', 'coach_record_decision')), event)
  const again = reduce(first, event)
  assert.equal(first.decisions.length, 1)
  assert.equal(again.decisions.length, 1)
  assert.match(again.diagnostics.lastRejected, /重复结果/)
})
 test('processed call IDs cannot be reused by a later call/result or a whole-pair replay', () => {
  const decision = { kind: 'decision', decision: { at: 0, kind: 'human', agent: 'fixture', reason: 'fixture only', thinking: null, score: null, tokens: null } }
  const firstCall = call('reused', 'coach_record_decision', 1)
  const firstResult = result('reused', decision, 2)
  const first = reduce(reduce(null, firstCall), firstResult)
  const later = reduce(reduce(first, call('reused', 'coach_record_decision', 3)), result('reused', decision, 4))
  const replay = reduce(reduce(first, firstCall), firstResult)
  assert.equal(first.decisions.length, 1)
  assert.equal(later.decisions.length, 1)
  assert.equal(replay.decisions.length, 1)
  assert.equal(later.closedCoachCalls.length, 1)
  assert.match(later.sourceIssue, /已处理/)
  assert.match(later.diagnostics.lastRejected, /重复结果/)
})
 test('closed-call ledger capacity rejects new calls without deleting prior identity', () => {
  const state = { ...reduce(start(), result('valid')), closedCoachCalls: Array.from({ length: 4096 }, (_, index) => ({ id: `closed-${index}`, name: 'coach_task_contract', callSeq: index * 2, resultSeq: index * 2 + 1 })) }
  const full = reduce(state, call('new-at-capacity', 'coach_task_contract', 9000))
  assert.equal(full.closedCoachCalls.length, 4096)
  assert.match(full.sourceIssue, /4096/)
  assert.equal(full.pendingCoachCalls.length, 0)
  assert.match(reduce(full, call('closed-0', 'coach_task_contract', 9001)).sourceIssue, /已处理/)
})
 test('conflicting message IDs, source kinds, roles and missing fields are rejected', () => {
  for (const mutate of [
    event => { event.data.message.source.callId = 'other' },
    event => { event.data.message.source.kind = 'model' },
    event => { event.data.message.role = 'assistant' },
    event => { delete event.data.message.toolCallId },
    event => { delete event.data.message.source },
  ]) {
    const event = result('valid'); mutate(event)
    const state = reduce(start(), event)
    assert.equal(state.contract, null)
    assert.match(state.diagnostics.lastRejected, /宿主Tool消息身份/)
  }
})
 test('failed tool outcomes never certify an embedded record', () => {
  for (const mutate of [event => { event.data.error = { name: 'FixtureError' } }, event => { event.data.message.isError = true }]) {
    const event = result('valid'); mutate(event)
    const state = reduce(start(), event)
    assert.equal(state.contract, null)
    assert.match(state.diagnostics.lastRejected, /失败的工具结果/)
  }
})
 test('results before their call and ambiguous reused call IDs fail closed', () => {
  assert.match(reduce(reduce(null, call('valid', 'coach_task_contract', 4)), result('valid', record, 3)).diagnostics.lastRejected, /序号/)
  const ambiguous = reduce(start(), call('valid', 'coach_gate_review', 2))
  const state = reduce(ambiguous, result('valid', record, 3))
  assert.equal(state.contract, null)
  assert.match(state.diagnostics.lastRejected, /冲突/)
})
 test('turn end invalidates outstanding calls instead of accepting late results', () => {
  const stopped = reduce(start(), { type: 'turn/end', seq: 2 })
  assert.equal(stopped.pendingCoachCalls.length, 0)
  assert.equal(reduce(stopped, result('valid', record, 3)).contract, null)
})
 test('prototype-like tool names and IDs cannot alias other sources', () => {
  for (const name of ['__proto__', 'constructor', 'toString']) {
    assert.equal(reduce(null, call('id', name)), null)
    assert.equal(reduce(null, result('id')).contract, null)
  }
  const state = reduce(reduce(null, call('__proto__')), result('__proto__'))
  assert.equal(state.contract.id, contract.id)
})
 test('interleaved valid calls retain separate identity until each result arrives', () => {
  const pending = reduce(start(), call('second', 'coach_task_contract', 2))
  const first = reduce(pending, result('valid', record, 3))
  assert.equal(first.pendingCoachCalls[0].id, 'second')
  const second = reduce(first, result('second', record, 4))
  assert.equal(second.pendingCoachCalls.length, 0)
  assert.equal(second.recordSource.callId, 'second')
})
 test('pending calls are bounded without evicting earlier valid calls', () => {
  let state = null
  for (let i = 0; i < 129; i++) state = reduce(state, call(`bounded-${i}`, 'coach_task_contract', i))
  assert.equal(state.pendingCoachCalls.length, 128)
  assert.match(state.sourceIssue, /128/)
  assert.equal(reduce(state, result('bounded-128', record, 130)).contract, null)
  assert.equal(reduce(state, result('bounded-0', record, 130)).contract.id, contract.id)
})
 test('read-only history output never writes even under a valid coach call', () => {
  const event = result('valid'); event.data.meta.coachReadOnly = true
  const state = reduce(start(), event)
  assert.equal(state.contract, null)
  assert.equal(state.pendingCoachCalls.length, 0)
})
 test('real registered contract tool metadata persists through the trusted event pair', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(definition) { tools.set(definition.name, definition); return () => {} } } })
  const tool = tools.get('coach_task_contract')
  const value = await tool.execute({ goal: contract.goal, category: 'feature' })
  const event = result('real'); event.data.meta = tool.output.presentationMeta({}, value)
  const state = reduce(reduce(null, call('real', tool.name)), event)
  assert.deepEqual(state.contract, value.coachRecord.contract)
  dispose()
})

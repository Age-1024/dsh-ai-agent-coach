// Offline execution-report fixtures, never independent product acceptance.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTaskContract, coachRecordOf, applyCoachSessionEvent as reduce, apply, reviewTaskContract, coachTaskSchema, registerCoachProjection } from '../lib/index.js'
import { createStageReport, stageStateOf } from '../lib/stage-records.js'
const SESSION = 'session-stage-fixture'
const c = () => buildTaskContract({ goal: 'Stage reporting fixture', category: 'feature', allowedPaths: ['lib/example.js'] })
function commit(state, name, record, seq = 2, id = `call-${seq}`) {
  const pending = reduce(state, { type: 'tool/call', seq: seq - 1, data: { name, callId: id } })
  return reduce(pending, { type: 'tool/result', seq, data: { meta: { coachRecord: record }, message: { role: 'tool', toolCallId: id, source: { kind: 'tool', callId: id }, content: [] } } })
}
const initial = contract => commit(null, 'coach_task_contract', coachRecordOf(contract))
const request = (contract, status = 'reported', evidenceRef = 'fixture://stage') => ({ contractHash: contract.integrity.hash, stageId: contract.stages[0].id, status, note: 'Offline execution fixture', evidenceRef })
const report = (state, contract, status = 'reported', ref = 'fixture://stage') => createStageReport(state, request(contract, status, ref), SESSION)

 test('new contracts preserve exact stage IDs and declared Gate bindings', () => {
  const contract = c(), state = initial(contract)
  assert.equal(state.contract.stages[0].id, 'feature-stage-1')
  assert.deepEqual(state.contract.stages[0].gateIds, ['context-understood'])
  assert.equal(stageStateOf(state).currentStageId, 'feature-stage-1')
})
 test('reported work persists with evidence and actual tool provenance, but is not verified', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  assert.equal(checked.ok, true)
  const state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  assert.equal(state.stageReports.length, 1)
  assert.equal(state.stageReports[0].source.callId, 'call-4')
  assert.equal(state.stageReports[0].verified, false)
  assert.equal(stageStateOf(state).stages[0].status, 'awaiting-review')
  assert.equal(stageStateOf(state).currentStageId, contract.stages[0].id)
  assert.ok(coachTaskSchema.safeParse(state).success)
})
 test('missing reported evidence becomes blocked, not completed or pass', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract, 'reported', '')
  assert.equal(checked.report.status, 'blocked')
  const state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  assert.equal(stageStateOf(state).stages[0].status, 'blocked')
  assert.match(state.stageReports[0].note, /缺少证据/)
})
 test('stale contract versions, missing IDs and self-declared pass are rejected', () => {
  const contract = c(), first = initial(contract)
  for (const changes of [{ contractHash: '0'.repeat(64) }, { stageId: 'missing' }, { status: 'pass' }, { status: 'completed' }]) {
    assert.equal(createStageReport(first, { ...request(contract), ...changes }, SESSION).ok, false)
  }
})
 test('an unreviewed previous stage cannot be skipped', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  const state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  const skip = createStageReport(state, { ...request(contract), stageId: contract.stages[1].id }, SESSION)
  assert.equal(skip.ok, false)
  assert.match(skip.reason, /不能跳阶段/)
})
 test('a matching recorded Gate allows the next report without claiming independent verification', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  let state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  const gate = reviewTaskContract(contract, [{ gateId: 'context-understood', status: 'pass', note: 'Offline Gate fixture', evidenceRef: checked.report.evidenceRef }])
  state = commit(state, 'coach_gate_review', { kind: 'gate-review', report: gate }, 6)
  assert.equal(stageStateOf(state).stages[0].status, 'gate-recorded')
  assert.equal(stageStateOf(state).verified, false)
  assert.equal(state.review.status, 'fail', 'remaining Gates are still unsubmitted')
  assert.equal(createStageReport(state, { ...request(contract), stageId: contract.stages[1].id }, SESSION).ok, true)
})
 test('different evidence, invalid Gate reports and todo completion cannot advance stages', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  const state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  const review = reviewTaskContract(contract, [{ gateId: 'context-understood', status: 'pass', note: 'fixture', evidenceRef: 'fixture://other' }])
  assert.equal(stageStateOf({ ...state, review }).stages[0].gateRecorded, false)
  assert.equal(stageStateOf({ ...state, review: { ...review, status: 'invalid' } }).stages[0].gateRecorded, false)
  assert.equal(stageStateOf({ ...state, todos: [{ content: 'all', status: 'completed' }] }).stages[0].status, 'awaiting-review')
})
 test('identical stage reports are idempotent; altered payload hashes are rejected', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  const state = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  const again = commit(state, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 6)
  assert.equal(again.stageReports.length, 1)
  const bad = commit(again, 'coach_stage_report', { kind: 'stage-report', stageReport: { ...checked.report, note: 'tampered' } }, 8)
  assert.equal(bad.stageReports.length, 1)
  assert.match(bad.diagnostics.lastRejected, /完整性/)
})
 test('a new contract resets current stage eligibility without changing historical input state', () => {
  const contract = c(), first = initial(contract), checked = report(first, contract)
  const old = commit(first, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 4)
  const next = buildTaskContract({ goal: contract.goal, category: 'feature', acceptance: ['new criterion'] })
  const state = commit(old, 'coach_task_contract', coachRecordOf(next), 6)
  assert.equal(state.stageReports.length, 0)
  assert.equal(old.stageReports.length, 1)
  assert.equal(stageStateOf(state).stages[0].status, 'pending')
})
 test('different session ownership and report capacity fail closed', () => {
  const contract = c(), first = initial(contract)
  assert.equal(createStageReport({ ...first, ownerSessionId: 'other' }, request(contract), SESSION).ok, false)
  const checked = report(first, contract)
  const state = { ...first, stageReports: Array.from({ length: 200 }, (_, index) => ({ ...checked.report, id: String(index) })) }
  assert.match(createStageReport(state, request(contract), SESSION).reason, /200/)
})
 test('normal root forks ignore inherited records and own their new contract and reports', () => {
  let definition
  registerCoachProjection({ register(value) { definition = value; return () => {} } })
  const contract = c(), forkId = 'session-fork'
  let state = definition.init({ id: forkId, parentSession: 'session-parent', isSeeded: true }, 5)
  const seed = commit(null, 'coach_task_contract', coachRecordOf(contract), 2)
  const parentReport = createStageReport(seed, request(contract), 'session-parent').report
  const inherited = { type: 'tool/result', seq: 4, data: { meta: { coachRecord: { kind: 'stage-report', stageReport: parentReport } } } }
  assert.equal(definition.apply(state, inherited), state)
  state = commit(state, 'coach_task_contract', coachRecordOf(contract), 6)
  assert.equal(state.ownerSessionId, forkId)
  const checked = createStageReport(state, request(contract), forkId)
  assert.equal(checked.ok, true)
  state = commit(state, 'coach_stage_report', { kind: 'stage-report', stageReport: checked.report }, 8)
  assert.equal(state.stageReports[0].sessionId, forkId)
  assert.equal(definition.wire.view(state).ownerSessionId, forkId)
  const foreign = commit(state, 'coach_stage_report', { kind: 'stage-report', stageReport: parentReport }, 10)
  assert.equal(foreign.stageReports.length, 1)
  assert.match(foreign.diagnostics.lastRejected, /另一会话/)
})
 test('child forks and unknown inherited boundaries do not gain user task state', () => {
  let definition
  registerCoachProjection({ register(value) { definition = value; return () => {} } })
  for (const [header, prefix] of [[{ id: 'child-fork', origin: 'subagent', parentSession: 'parent', isSeeded: true }, 5], [{ id: 'unknown-fork', parentSession: 'parent', isSeeded: true }, undefined]]) {
    const state = definition.init(header, prefix)
    const next = commit(state, 'coach_task_contract', coachRecordOf(c()), 8)
    assert.equal(next.contract, null)
    assert.equal(definition.wire.view(next), null)
  }
})
 test('registered tool reads only the real owning session and never executes code', async () => {
  const contract = c(), state = initial(contract), tools = new Map()
  const registry = { register() { return () => {} }, stateOf(session, key) { assert.equal(session.id, SESSION); assert.equal(key, 'coachTask'); return state } }
  const dispose = apply({ sessionProjections: registry, tools: { register(definition) { tools.set(definition.name, definition); return () => {} } } })
  const tool = tools.get('coach_stage_report')
  const actor = { id: SESSION, session: { id: SESSION, header: {} }, prompt() { assert.fail('no message') } }
  const value = await tool.execute(request(contract), { agent: actor, ctx: { sessionProjections: registry } })
  assert.equal(value.report.status, 'reported')
  const persisted = commit(state, tool.name, value.coachRecord, 4)
  assert.equal(persisted.stageReports.length, 1)
  assert.deepEqual(tool.output.presentationMeta({}, value), { coachRecord: value.coachRecord })
  const child = await tool.execute(request(contract), { agent: { ...actor, session: { ...actor.session, header: { origin: 'subagent' } } } })
  assert.equal(child.report.status, 'blocked')
  assert.deepEqual(tool.output.presentationMeta({}, child), { coachReadOnly: true })
  dispose()
})

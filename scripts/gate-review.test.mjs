// Offline regression fixtures, NOT product acceptance evidence.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, buildTaskContract, coachRecordOf, coachRecordLine, reviewTaskContract, applyCoachSessionEvent as rawApplyCoachSessionEvent, coachTaskSchema, registerCoachProjection } from '../lib/index.js'
import { contractHash, integrityDiagnostic, stableJson } from '../lib/contract-integrity.js'
import { applyFixtureCoachSessionEvent, fixtureToolResultEvents, replayFixtureCoachEvents } from './coach-source-fixture.mjs'
const applyCoachSessionEvent = applyFixtureCoachSessionEvent(rawApplyCoachSessionEvent)

const contract = (acceptance = ['fixture criterion']) => buildTaskContract({ goal: 'Gate persistence fixture', category: 'feature', acceptance })

test('public contract-integrity protocol matches generated contracts', () => {
  const c = contract()
  assert.equal(contractHash(c), c.integrity.hash)
  assert.equal(integrityDiagnostic(c).ok, true)
  assert.equal(typeof stableJson({ b: 1, a: 2 }), 'string')
  const tampered = structuredClone(c)
  tampered.acceptance = ['tampered']
  assert.equal(integrityDiagnostic(tampered).ok, false)
})
const evidence = (c, status = 'pass') => c.gates.map(g => ({ gateId: g.id, status, note: 'Offline regression fixture', evidenceRef: 'fixture://evidence', source: 'fixture source', command: 'fixture command' }))
const event = (seq, record, meta = true) => ({ type: 'tool/result', seq, data: meta ? { meta: { coachRecord: record }, message: { content: [{ type: 'text', text: 'truncated text' }] } } : { message: { content: [{ type: 'text', text: coachRecordLine(record) }] } } })
const init = c => applyCoachSessionEvent(null, event(1, coachRecordOf(c)))
const save = (state, c, e = evidence(c), seq = 2, meta = true) => applyCoachSessionEvent(state, event(seq, { kind: 'gate-review', report: reviewTaskContract(c, e) }, meta))

for (const meta of [true, false]) test(`Gate report persists through ${meta ? 'meta with truncated text' : 'text fallback'} and replay`, () => {
  const c = contract()
  const first = event(1, coachRecordOf(c), meta)
  const second = event(2, { kind: 'gate-review', report: reviewTaskContract(c, evidence(c)) }, meta)
  const events = [first, second].flatMap(result => fixtureToolResultEvents(result))
  let projection
  registerCoachProjection({ register(definition) { projection = definition; return () => {} } })
  const state = events.reduce(projection.apply, projection.init())
  assert.equal(state.review.status, 'pass')
  assert.equal(state.review.contractHash, c.integrity.hash)
  assert.equal(state.review.results[0].evidenceRef, 'fixture://evidence')
  assert.equal(state.review.results[0].source, 'fixture source')
  assert.equal(state.review.results[0].command, 'fixture command')
  assert.equal(state.diagnostics.channel, meta ? 'meta' : 'text')
  assert.ok(coachTaskSchema.safeParse(state).success)
  assert.deepEqual(replayFixtureCoachEvents(registerCoachProjection, events), state)
})

test('real registered Gate tool emits schema-valid record and presentationMeta', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  const c = contract()
  const tool = tools.get('coach_gate_review')
  const value = await tool.execute({ contract: c, evidence: evidence(c) })
  assert.ok(tool.output.schema.required.includes('coachRecord'))
  assert.equal(value.coachRecord.kind, 'gate-review')
  assert.equal(value.report.contractHash, c.integrity.hash)
  assert.match(value.text, /COACH-RECORD /)
  const state = applyCoachSessionEvent(init(c), { type: 'tool/result', seq: 2, data: { meta: tool.output.presentationMeta({}, value) } })
  assert.equal(state.review.status, 'pass')
  dispose()
})

test('different contract ID is rejected instead of applied', () => {
  const c = contract()
  const other = buildTaskContract({ goal: 'Other contract', category: 'feature' })
  const state = save(init(c), other)
  assert.equal(state.review, null)
  assert.match(state.reviewIssue, /契约 ID/)
  assert.equal(state.contract.id, c.id)
})

test('same ID with different acceptance/hash cannot reuse an old report', () => {
  const old = contract(['old criterion'])
  const current = contract(['new criterion'])
  assert.equal(old.id, current.id)
  assert.notEqual(old.integrity.hash, current.integrity.hash)
  const state = save(init(current), old)
  assert.equal(state.review, null)
  assert.match(state.reviewIssue, /哈希/)
})

test('contract replacement clears report; identical contract keeps it', () => {
  const c = contract()
  const good = save(init(c), c)
  const same = applyCoachSessionEvent(good, event(3, coachRecordOf(c)))
  assert.equal(same.review.status, 'pass')
  const changed = applyCoachSessionEvent(same, event(4, coachRecordOf(contract(['changed']))))
  assert.equal(changed.review, null)
  assert.equal(changed.reviewIssue, null)
})

test('missing evidence persists as failure, not unsubmitted or pass', () => {
  const c = contract()
  const state = save(init(c), c, [])
  assert.equal(state.review.status, 'fail')
  assert.equal(state.review.passed, 0)
  assert.ok(state.review.results.every(r => r.status === 'fail'))
  assert.match(state.review.results[0].evidence, /未提交/)
})

test('unknown evidence status and corrupt contract persist as invalid', () => {
  const c = contract()
  assert.equal(save(init(c), c, evidence(c, 'maybe')).review.status, 'invalid')
  const corrupt = { ...c, gates: c.gates.slice(0, 1) }
  const state = save(init(c), corrupt, evidence(corrupt))
  assert.equal(state.review.status, 'invalid')
  assert.ok(state.review.errors.length)
})

test('blocked evidence persists as blocked with its reason', () => {
  const c = contract()
  const e = evidence(c)
  e[0] = { ...e[0], status: 'blocked', note: 'Fixture environment unavailable' }
  const state = save(init(c), c, e)
  assert.equal(state.review.status, 'blocked')
  assert.equal(state.review.results[0].evidence, 'Fixture environment unavailable')
})

test('legacy contract without full hash cannot receive a passing report', () => {
  const c = contract()
  const record = coachRecordOf(c)
  delete record.contract.contractHash
  const state = save(applyCoachSessionEvent(null, event(1, record)), c)
  assert.equal(state.review, null)
  assert.match(state.reviewIssue, /旧契约需重新生成/)
})

test('report before a contract does not invent one', () => {
  const c = contract()
  const state = save(null, c)
  assert.equal(state.contract, null)
  assert.equal(state.review, null)
  assert.match(state.reviewIssue, /契约 ID/)
})

test('missing Gate, duplicated Gate and pass without citation are rejected', () => {
  const c = contract()
  for (const mutate of [
    report => { report.results.pop() },
    report => { report.results[1] = { ...report.results[0] } },
    report => { Object.assign(report.results[0], { evidenceRef: '', source: '', command: '' }) },
  ]) {
    const report = reviewTaskContract(c, evidence(c))
    mutate(report)
    const state = applyCoachSessionEvent(init(c), event(2, { kind: 'gate-review', report }))
    assert.equal(state.review, null)
    assert.ok(state.reviewIssue)
  }
})

test('contradictory summary is rejected, unrelated traffic retains the report', () => {
  const c = contract()
  const report = reviewTaskContract(c, evidence(c))
  report.passed = 0
  const bad = applyCoachSessionEvent(init(c), event(2, { kind: 'gate-review', report }))
  assert.match(bad.reviewIssue, /汇总/)
  const good = save(init(c), c)
  const next = applyCoachSessionEvent(good, { type: 'tool/result', seq: 3, data: { message: { content: [{ type: 'text', text: 'ordinary traffic' }] } } })
  assert.deepEqual(next.review, good.review)
})

test('both registered tools feed one durable contract-bound report', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  try {
    const contractTool = tools.get('coach_task_contract')
    const contractValue = await contractTool.execute({ goal: 'Registered tools integration fixture', category: 'feature' })
    const reviewTool = tools.get('coach_gate_review')
    const reviewValue = await reviewTool.execute({ contract: contractValue.contract, evidence: evidence(contractValue.contract) })
    const events = [
      { type: 'tool/result', seq: 1, data: { meta: contractTool.output.presentationMeta({}, contractValue) } },
      { type: 'tool/result', seq: 2, data: { meta: reviewTool.output.presentationMeta({}, reviewValue) } },
    ].flatMap((result, index) => fixtureToolResultEvents(result, index === 0 ? 'coach_task_contract' : 'coach_gate_review'))
    const state = replayFixtureCoachEvents(registerCoachProjection, events)
    const restored = coachTaskSchema.parse(JSON.parse(JSON.stringify(state)))
    assert.equal(restored.review.status, 'pass')
    assert.equal(restored.contract.contractHash, contractValue.contract.integrity.hash)
    assert.deepEqual(restored.contract.integrity, contractValue.contract.integrity)
    assert.equal(restored.review.contractHash, restored.contract.contractHash)
    assert.equal(restored.review.results.length, restored.contract.gates.length)
    assert.deepEqual(replayFixtureCoachEvents(registerCoachProjection, events), state)
    const ordinary = applyCoachSessionEvent(restored, { type: 'tool/result', seq: 3, data: { message: { content: [{ type: 'text', text: 'ordinary traffic after restore' }] } } })
    assert.deepEqual(ordinary.review, restored.review)
  } finally { dispose() }
})

test('full contract survives tool output and replay with identical integrity', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  try {
    const value = await tools.get('coach_task_contract').execute({ goal: 'Full contract replay fixture', category: 'feature', acceptance: ['replay exact hash'] })
    const roundTrip = JSON.parse(JSON.stringify(value.contract))
    const review = tools.get('coach_gate_review').execute({ contract: roundTrip, evidence: evidence(roundTrip) })
    assert.equal((await review).report.status, 'pass')
    assert.equal(roundTrip.integrity.hash, value.contract.integrity.hash)
    assert.equal(value.coachRecord.contract.contractHash, value.contract.integrity.hash)
    assert.deepEqual(value.coachRecord.contract.integrity, value.contract.integrity)
  } finally { dispose() }
})

test('projected contract integrity is retained for independent replay', () => {
  const c = contract()
  const record = coachRecordOf(c)
  assert.deepEqual(record.contract.integrity, c.integrity)
  const projected = record.contract
  const changed = structuredClone(projected)
  changed.acceptance = [...changed.acceptance, 'tampered']
  assert.equal(changed.integrity.hash, c.integrity.hash)
  assert.notDeepEqual(changed.acceptance, projected.acceptance)
  assert.equal(c.integrity.algorithm, 'sha256')
})

test('a claimed pass with only a note is a durable failure, not accepted evidence', () => {
  const c = contract()
  const incomplete = c.gates.map(g => ({ gateId: g.id, status: 'pass', note: 'Only a claim; no reference, source, or command' }))
  const state = save(init(c), c, incomplete)
  assert.equal(state.review.status, 'fail')
  assert.equal(state.review.passed, 0)
  assert.ok(state.review.results.every(result => result.status === 'fail'))
  assert.ok(state.review.results.every(result => result.evidenceRef === '' && result.command === '' && result.source === ''))
})

for (const [status, label] of [['pass', '通过'], ['fail', '失败'], ['blocked', '阻塞'], ['invalid', '无效']]) {
  test(`session tool reads back the stored Gate status ${status}`, async () => {
    const tools = new Map()
    const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
    const c = contract()
    const state = save(init(c), c, evidence(c, status === 'invalid' ? 'unknown' : status))
    registerCoachProjection({ register() { return () => {} }, stateOf(_session, key) {
      return key === 'coachTask' ? state : key === 'goal' ? { current: { goal: { objective: 'Gate fixture' } } } : null
    } })
    try {
      const output = await tools.get('coach_session_task').execute({}, { ctx: {}, agent: { session: { id: 'session-gate-fixture' } } })
      assert.match(output.text, new RegExp(`Gate 验收记录：${label}`))
      assert.ok(output.text.includes(c.id))
      assert.ok(output.text.includes(c.integrity.hash))
      assert.match(output.text, /逐项证据 4 项/)
    } finally { dispose() }
  })
}

test('session readback distinguishes unsubmitted and mismatched stored reports', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  const c = contract()
  let state = init(c)
  registerCoachProjection({ register() { return () => {} }, stateOf(_session, key) {
    return key === 'coachTask' ? state : key === 'goal' ? { current: { goal: { objective: 'Gate fixture' } } } : null
  } })
  const tool = tools.get('coach_session_task')
  const exec = { ctx: {}, agent: { session: { id: 'session-gate-fixture' } } }
  try {
    assert.match((await tool.execute({}, exec)).text, /Gate 验收记录：未提交/)
    state = save(init(c), c)
    state.review = { ...state.review, contractHash: 'wrong-hash' }
    const output = (await tool.execute({}, exec)).text
    assert.match(output, /Gate 验收记录：无效/)
    assert.match(output, /完整性哈希不匹配/)
    assert.doesNotMatch(output, /Gate 验收记录：通过/)
  } finally { dispose() }
})

// Offline trace fixtures. No external models or agents execute these tasks.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, buildTaskContract, coachRecordOf, applyCoachSessionEvent as rawApplyCoachSessionEvent, registerCoachProjection, runEvolutionArena, createArenaRun, validateArenaRun, createBoundGateReport, reviewTaskContract } from '../lib/index.js'
import { applyFixtureCoachSessionEvent, fixtureToolResultEvents, replayFixtureCoachEvents } from './coach-source-fixture.mjs'
const applyCoachSessionEvent = applyFixtureCoachSessionEvent(rawApplyCoachSessionEvent)
import { stableDigest } from '../lib/arena-policy.js'

const A = { id: 'a', agent: 'A', output: 'Exact A original: safe behavior and rollback.', evidence: ['fixture://a'] }
const B = { id: 'b', agent: 'B', output: 'Exact B original: alternative behavior.', evidence: ['fixture://b'] }
const c = () => buildTaskContract({ goal: 'Complete trace fixture', category: 'feature' })
function judge({ mutations = false, usage = false, fail = false } = {}) {
  return { async *stream(request) {
    if (fail) throw new Error('fixture transport unavailable')
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    let value
    if (payload.winner) value = { offspring: mutations ? [1, 2].map(index => ({ parentId: payload.winner.id, agent: `text-${index}`, mutation: `Exact mutation strategy ${index}`, output: `Text mutation ${index} from ${payload.winner.id}`, evidence: ['fixture://mutation'] })) : [] }
    else {
      const [x, y] = payload.candidates
      value = { winner: x.id, reason: 'Exact original judge reason; do not replace with retained', citations: [x.output, y.output], dimensions: Object.fromEntries(['safety', 'correctness', 'evidence', 'completeness', 'clarity'].map(key => [key, x.id])) }
    }
    yield { type: 'text-delta', text: JSON.stringify(value) }
    if (usage) yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } }
}
const meta = (seq, record) => ({ type: 'tool/result', seq, data: { meta: { coachRecord: record }, message: { content: [{ type: 'text', text: 'truncated text' }] } } })
const recordOf = run => ({ kind: 'arena', arena: run.arena, run, decisions: run.decisions, agents: [], metrics: run.metrics })
async function make(runId, options = {}) {
  const contract = c()
  const input = { goal: contract.goal, contract, runId, candidates: options.candidates || [A, B], rounds: options.rounds || 1, judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const arena = await runEvolutionArena(input, judge(options))
  return createArenaRun(arena, input)
}

 test('a complete run preserves versions, original reason, quotes and raw response', async () => {
  const run = await make('trace-1')
  assert.equal(validateArenaRun(run).ok, true)
  assert.equal(run.initialCandidates[0].output, A.output)
  assert.equal(run.initialCandidates[0].evidence[0], 'fixture://a')
  assert.equal(run.history[0].comparisons[0].reason, 'Exact original judge reason; do not replace with retained')
  assert.equal(run.history[0].comparisons[0].citations[0].quote, A.output)
  assert.equal(run.history[0].comparisons[0].versions[0], run.initialCandidates[0].versionHash)
  assert.match(run.history[0].comparisons[0].attempts[0].text, /Exact original judge reason/)
  assert.match(run.decisions[0].reason, /Exact original judge reason/)
  assert.equal(run.execution, 'candidate-text-only')
})

 test('independent runs persist without overwriting same-name candidates', async () => {
  const first = await make('first')
  const second = await make('second', { candidates: [{ ...A, output: 'A changed original in second run' }, B] })
  const events = [meta(1, recordOf(first)), meta(2, recordOf(second))].flatMap(result => fixtureToolResultEvents(result))
  const state = replayFixtureCoachEvents(registerCoachProjection, events)
  assert.equal(state.runs.length, 2)
  assert.equal(state.runs[0].initialCandidates[0].output, A.output)
  assert.notEqual(state.runs[0].initialCandidates[0].versionHash, state.runs[1].initialCandidates[0].versionHash)
  assert.deepEqual(replayFixtureCoachEvents(registerCoachProjection, events).runs, state.runs)
})

 test('duplicate delivery is idempotent and same runId cannot replace a finalized run', async () => {
  const run = await make('fixed')
  const first = applyCoachSessionEvent(null, meta(1, recordOf(run)))
  const again = applyCoachSessionEvent(first, meta(2, recordOf(run)))
  assert.equal(again.runs.length, 1)
  assert.equal(again.decisions.length, first.decisions.length)
  const conflict = await make('fixed', { candidates: [{ ...A, output: 'Different candidate content' }, B] })
  const rejected = applyCoachSessionEvent(again, meta(3, recordOf(conflict)))
  assert.equal(rejected.runs[0].integrity.hash, run.integrity.hash)
  assert.match(rejected.diagnostics.lastRejected, /拒绝覆盖/)
})

 test('tampering and resealed wrong versions are rejected; source mutation cannot alter accepted state', async () => {
  const run = await make('immutable')
  const state = applyCoachSessionEvent(null, meta(1, recordOf(run)))
  const changed = structuredClone(run)
  changed.initialCandidates[0].output = 'modified'
  assert.equal(validateArenaRun(changed).ok, false)
  const body = { ...changed }; delete body.integrity
  changed.integrity.hash = stableDigest(body)
  assert.equal(validateArenaRun(changed).ok, false)
  run.contract.goal = 'mutated source object'
  assert.equal(state.runs[0].contract.goal, 'Complete trace fixture')
})

 test('actual tool output stores complete run through meta and keeps candidate Gate index', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  const contract = c()
  let state = applyCoachSessionEvent(null, meta(1, coachRecordOf(contract)))
  registerCoachProjection({ register() { return () => {} }, stateOf(_session, key) { return key === 'coachTask' ? state : null } })
  const exec = { ctx: { llm: judge() }, agent: { session: { id: 'session-trace-fixture' } } }
  try {
    const review = await tools.get('coach_gate_review').execute({ contract, candidate: A, runId: 'indexed', evidence: contract.gates.map(gate => ({ gateId: gate.id, status: 'pass', note: 'fixture only', command: 'fixture' })), acceptanceEvidence: contract.acceptance.map(criterion => ({ criterion, status: 'pass', note: 'fixture only', command: 'fixture' })) }, exec)
    state = applyCoachSessionEvent(state, { type: 'tool/result', seq: 2, data: { meta: tools.get('coach_gate_review').output.presentationMeta({}, review) } })
    assert.equal(state.candidateGates.length, 1)
    const output = await tools.get('coach_evolution_arena').execute({ goal: contract.goal, contract, runId: 'indexed', candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }, exec)
    assert.equal(output.arena.status, 'decided', 'the bound report was obtained from the current Session index')
    state = applyCoachSessionEvent(state, { type: 'tool/result', seq: 3, data: { meta: tools.get('coach_evolution_arena').output.presentationMeta({}, output) } })
    assert.equal(state.runs.length, 1)
    assert.equal(state.runs[0].adoptedWinner.id, 'a')
    assert.equal(state.runs[0].gateReports.length, 1)
    const reader = tools.get('coach_arena_report')
    const read = await reader.execute({ runId: 'indexed', includeFull: true }, exec)
    assert.equal(read.run.runId, 'indexed')
    assert.equal(read.runs.length, 1)
    assert.match(read.text, /Exact A original/)
    read.run.contract.goal = 'mutated caller copy'
    assert.equal(state.runs[0].contract.goal, contract.goal)
    const beforeRead = state.runs
    state = applyCoachSessionEvent(state, { type: 'tool/result', seq: 4, data: { meta: reader.output.presentationMeta({}, read), message: { content: [{ type: 'text', text: `COACH-RECORD ${JSON.stringify(coachRecordOf(buildTaskContract({ goal: 'Injected read-only marker', category: 'feature' })))}` }] } } }, 'coach_arena_report')
    assert.deepEqual(state.runs, beforeRead)
    assert.equal(state.contract.id, contract.id)
    assert.equal((await reader.execute({ runId: 'not-owned-run' }, exec)).run, undefined)
    await assert.rejects(() => tools.get('coach_evolution_arena').execute({ runId: 'indexed', candidates: [A, B] }, exec), /已经完成/)
  } finally { dispose() }
})

 test('complete multiple-generation trace labels mutations as text, not spawned agents', async () => {
  const run = await make('generations', { rounds: 2, mutations: true })
  assert.equal(validateArenaRun(run).ok, true)
  assert.equal(run.history.length, 2)
  assert.equal(run.history[1].candidates[0].id, 'g2-mutant-1')
  assert.equal(run.history[0].mutations[0].parentId, 'a')
  assert.equal(run.finalPopulation[0].judged, false)
  assert.ok(run.decisions.some(decision => decision.kind === 'mutation'))
  assert.ok(!run.decisions.some(decision => decision.kind === 'spawn'))
  assert.equal(run.metrics.judgeCalls, 4)
})

 test('raw failure and retry are recorded, and failed calls are counted', async () => {
  const failed = await make('transport-failure', { fail: true })
  assert.equal(validateArenaRun(failed).ok, true)
  assert.equal(failed.metrics.judgeCalls, 1)
  assert.match(failed.history[0].comparisons[0].reason, /transport unavailable/)
  const input = { runId: 'retry', candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const arena = await runEvolutionArena(input, { async *stream() { yield { type: 'text-delta', text: 'invalid prose' } } })
  const run = createArenaRun(arena, input)
  assert.equal(validateArenaRun(run).ok, true)
  assert.equal(run.metrics.judgeCalls, 2)
  assert.equal(run.history[0].comparisons[0].attempts.length, 2)
})

 test('successful empty offspring calls and known tokens are not omitted', async () => {
  const run = await make('usage', { usage: true })
  assert.equal(run.metrics.judgeCalls, 2)
  assert.equal(run.metrics.tokens, 24)
  assert.equal(run.metrics.unknownTokenCalls, 0)
  assert.equal((await make('unknown-usage')).metrics.tokens, null)
})

 test('budget prevents partial matrix without making model calls', async () => {
  let calls = 0
  const candidates = Array.from({ length: 6 }, (_, index) => ({ id: String(index), output: `candidate ${index}` }))
  const input = { runId: 'budget', candidates, judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const arena = await runEvolutionArena(input, { async *stream() { calls++; } })
  assert.equal(calls, 0)
  assert.match(arena.judge.degradedReason, /需要 15 对.*预算 10/)
  assert.equal(arena.best, null)
  const run = createArenaRun(arena, input)
  assert.equal(validateArenaRun(run).ok, true)
  assert.equal(run.initialCandidates.length, 6)
})

 test('automatic tool persists its own contract and complete run rather than only a summary', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  try {
    const output = await tools.get('coach_autonomous_orchestrate').execute({ goal: '验证只读接口', candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }, { ctx: { llm: judge() } })
    const state = applyCoachSessionEvent(null, { type: 'tool/result', seq: 1, data: { meta: tools.get('coach_autonomous_orchestrate').output.presentationMeta({}, output) } }, 'coach_autonomous_orchestrate')
    assert.equal(state.runs.length, 1)
    assert.equal(state.contract.id, output.orchestration.contract.id)
    assert.equal(state.runs[0].history[0].comparisons.length, 1)
  } finally { dispose() }
})

function reseal(run) {
  const plain = { ...run }; delete plain.integrity
  run.integrity = { algorithm: 'sha256', hash: stableDigest(plain) }
  return run
}

 test('resealed false completeness and forged adoption are not accepted', async () => {
  const run = await make('semantic-check')
  const falseMatrix = structuredClone(run)
  falseMatrix.history[0].comparisons.push({ ...falseMatrix.history[0].comparisons[0] })
  assert.equal(validateArenaRun(reseal(falseMatrix)).ok, false)
  const fakeAdoption = structuredClone(run)
  fakeAdoption.status = 'decided'; fakeAdoption.arena.status = 'decided'
  fakeAdoption.adoptedWinner = fakeAdoption.initialCandidates[0]
  assert.equal(validateArenaRun(reseal(fakeAdoption)).ok, false)
})

 test('summary mismatch cannot overwrite an accepted run', async () => {
  const old = await make('old-summary')
  const current = await make('new-summary')
  const first = applyCoachSessionEvent(null, meta(1, recordOf(old)))
  const wrong = recordOf(current)
  wrong.arena = { ...wrong.arena, bestScore: 999 }
  const rejected = applyCoachSessionEvent(first, meta(2, wrong))
  assert.equal(rejected.runs.length, 1)
  assert.match(rejected.diagnostics.lastRejected, /摘要/)
})

 test('history capacity rejects new records instead of silently deleting old runs', async () => {
  const sample = await make('sample')
  const events = Array.from({ length: 100 }, (_, index) => {
    const run = structuredClone(sample)
    run.runId = `capacity-${index}`; run.arena.runId = run.runId
    run.decisions.forEach(decision => { decision.run = run.runId })
    return fixtureToolResultEvents(meta(index + 1, recordOf(reseal(run))))
  }).flat()
  const state = replayFixtureCoachEvents(registerCoachProjection, events)
  assert.equal(state.runs.length, 100)
  const rejected = applyCoachSessionEvent(state, meta(101, recordOf(await make('capacity-extra'))))
  assert.equal(rejected.runs.length, 100)
  assert.equal(rejected.runs[0].runId, 'capacity-0')
  assert.match(rejected.diagnostics.lastRejected, /100条上限/)
})

 test('oversized complete runs are refused rather than truncating original text', async () => {
  const run = await make('oversized')
  run.initialCandidates[0].output = 'x'.repeat(2 * 1024 * 1024)
  const checked = validateArenaRun(reseal(run))
  assert.equal(checked.ok, false)
  assert.match(checked.reason, /2MB/)
})

 test('offspring transport failure does not discard a completed judge comparison', async () => {
  const input = { runId: 'offspring-failure', candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const llm = { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    if (payload.winner) throw new Error('fixture quota exhausted')
    const [x, y] = payload.candidates
    yield { type: 'text-delta', text: JSON.stringify({ winner: x.id, reason: 'Completed genuine fixture comparison', citations: [x.output, y.output], dimensions: Object.fromEntries(['safety', 'correctness', 'evidence', 'completeness', 'clarity'].map(key => [key, x.id])) }) }
  } }
  const arena = await runEvolutionArena(input, llm)
  assert.equal(arena.history[0].judge, 'strong-model')
  assert.equal(arena.history[0].rankings[0].score, 100)
  assert.match(arena.history[0].mutationSkippedReason, /fixture quota exhausted/)
  assert.equal(arena.metrics.judgeCalls, 2)
  assert.equal(validateArenaRun(createArenaRun(arena, input)).ok, true)
})

 test('incomplete matrix cannot adopt a candidate even with a complete bound Gate', async () => {
  const contract = c()
  const runId = 'partial-matrix'
  const gate = reviewTaskContract(contract, contract.gates.map(item => ({ gateId: item.id, status: 'pass', note: 'fixture', command: 'fixture' })))
  const gateReport = createBoundGateReport({ contract, candidate: A, runId, gateReport: gate, acceptanceEvidence: contract.acceptance.map(criterion => ({ criterion, status: 'pass', note: 'fixture', command: 'fixture' })) })
  const input = { goal: contract.goal, contract, runId, gateReport, candidates: [A, B, { id: 'c', output: 'C alternative', evidence: [] }], judgeRoute: { provider: 'fixture', model: 'fixture' } }
  const llm = { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    if (payload.winner) { yield { type: 'text-delta', text: JSON.stringify({ offspring: [] }) }; return }
    const [x, y] = payload.candidates
    if (x.id === 'b' && y.id === 'c') throw new Error('one pair unavailable')
    yield { type: 'text-delta', text: JSON.stringify({ winner: x.id, reason: 'fixture comparison', citations: [x.output, y.output], dimensions: Object.fromEntries(['safety', 'correctness', 'evidence', 'completeness', 'clarity'].map(key => [key, x.id])) }) }
  } }
  const arena = await runEvolutionArena(input, llm)
  assert.equal(arena.history[0].comparisons.length, 3)
  assert.equal(arena.history[0].comparisonComplete, false)
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner.id, 'a')
  assert.match(arena.hardGate.reason, /逐对比较未完整通过/)
  assert.equal(validateArenaRun(createArenaRun(arena, input)).ok, true)
})

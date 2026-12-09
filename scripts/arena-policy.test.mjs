// Offline fixtures only. No external model or actual implementation is executed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTaskContract, reviewTaskContract, runEvolutionArena, createBoundGateReport, assessBoundGateReport, candidateVersionHash, weightedTotal, citationVerdict, apply } from '../lib/index.js'

const A = { id: 'a', agent: 'A', output: 'A: atomic token checks, fail closed, tests.', evidence: ['fixture://a'] }
const B = { id: 'b', agent: 'B', output: 'B: readable design and complete documentation.', evidence: ['fixture://b'] }
const contract = () => buildTaskContract({ goal: 'Arena policy fixture', category: 'feature', acceptance: ['atomic behavior', 'regression proof'] })
const gate = c => reviewTaskContract(c, c.gates.map(item => ({ gateId: item.id, status: 'pass', note: 'fixture only', command: 'fixture command' })))
const acceptance = c => c.acceptance.map(criterion => ({ criterion, status: 'pass', note: 'fixture only', evidenceRef: 'fixture://acceptance' }))
const bound = (c, candidate = A, runId = 'run-fixture') => createBoundGateReport({ contract: c, candidate, runId, gateReport: gate(c), acceptanceEvidence: acceptance(c) })
const check = (c, report, candidate = A, runId = 'run-fixture') => assessBoundGateReport({ contract: c, candidate, runId, report })
function judge() {
  return { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    if (payload.winner) { yield { type: 'text-delta', text: JSON.stringify({ offspring: [] }) }; return }
    const [x, y] = payload.candidates
    yield { type: 'text-delta', text: JSON.stringify({ winner: y.id, reason: 'Overall model preference differs from the owner weighting', citations: [x.output, y.output], dimensions: { safety: x.id, correctness: x.id, evidence: y.id, completeness: y.id, clarity: y.id } }) }
  } }
}

 test('complete bound Gate and acceptance evidence opens only the exact candidate', () => {
  const c = contract()
  const report = bound(c)
  assert.equal(check(c, report).open, true)
  assert.equal(check(c, report).candidateHash, candidateVersionHash(A))
  assert.equal(check(c, report, B).open, false)
})

 test('missing and status-only reports never open adoption', () => {
  const c = contract()
  assert.equal(check(c, null).open, false)
  assert.equal(check(c, { status: 'pass', passed: 4, total: 4 }).open, false)
  assert.equal(check(c, gate(c)).open, false, 'a general task Gate report is not a candidate-bound report')
})

 test('same id with changed contract acceptance cannot use the old report', () => {
  const old = contract()
  const next = buildTaskContract({ goal: old.goal, category: old.category, acceptance: ['changed criterion'] })
  assert.equal(old.id, next.id)
  assert.equal(check(next, bound(old)).open, false)
})

 test('changing run, candidate output or evidence declarations invalidates binding', () => {
  const c = contract()
  const report = bound(c)
  assert.equal(check(c, report, A, 'another-run').open, false)
  assert.equal(check(c, report, { ...A, output: A.output + ' changed' }).open, false)
  assert.equal(check(c, report, { ...A, evidence: ['fixture://changed'] }).open, false)
})

 test('changing the wrapper or nested evidence fails its integrity seal', () => {
  const c = contract()
  const report = bound(c)
  const changed = structuredClone(report)
  changed.gateReport.results[0].evidence = 'modified after review'
  assert.equal(check(c, changed).open, false)
})

 test('missing, duplicated, blocked or claim-only acceptance proof cannot open adoption', () => {
  const c = contract()
  for (const evidence of [[], [acceptance(c)[0], acceptance(c)[0]], acceptance(c).map(item => ({ ...item, status: 'blocked' })), c.acceptance.map(criterion => ({ criterion, status: 'pass', note: 'only a claim' }))]) {
    const report = createBoundGateReport({ contract: c, candidate: A, runId: 'run-fixture', gateReport: gate(c), acceptanceEvidence: evidence })
    assert.equal(check(c, report).open, false)
  }
})

 test('claimed pass with incomplete Gate results is still rejected after resealing', () => {
  const c = contract()
  const fake = gate(c)
  fake.results.pop()
  const report = createBoundGateReport({ contract: c, candidate: A, runId: 'run-fixture', gateReport: fake, acceptanceEvidence: acceptance(c) })
  assert.equal(check(c, report).open, false)
})

 test('no current full contract never permits adoption', () => {
  const c = contract()
  assert.equal(check({ ...c, integrity: undefined }, bound(c)).open, false)
  assert.equal(assessBoundGateReport({ contract: null, candidate: A, runId: 'run-fixture', report: bound(c) }).open, false)
})

 test('weights can reverse overall pair preference, with diagnostics kept separate', async () => {
  const c = contract()
  const arena = await runEvolutionArena({ goal: c.goal, candidates: [A, B], contract: c, runId: 'run-fixture', gateReport: bound(c), judgeRoute: { provider: 'fixture', model: 'fixture' } }, judge())
  assert.equal(arena.status, 'decided')
  assert.equal(arena.best.id, 'a')
  assert.equal(arena.best.score, 70, 'safety40 + correctness30 wins')
  assert.equal(arena.history[0].rankings[0].pairWinRate, 0, 'overall model preference did not choose A')
  assert.equal(arena.history[0].rankings[1].score, 30)
  assert.equal(arena.hardGate.open, true)
})

 test('judging without any report remains direction-only and cannot name an adopted winner', async () => {
  const c = contract()
  const arena = await runEvolutionArena({ goal: c.goal, candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }, judge())
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner.id, 'a')
  assert.equal(arena.judgedBy, 'judge')
  assert.equal(arena.hardGate.open, false)
  assert.equal(arena.nextGenerationBriefs.length, 0)
})

 test('a matching report for a different ranked candidate cannot adopt the merit winner', async () => {
  const c = contract()
  const arena = await runEvolutionArena({ goal: c.goal, candidates: [A, B], contract: c, runId: 'run-fixture', gateReport: bound(c, B), judgeRoute: { provider: 'fixture', model: 'fixture' } }, judge())
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner.id, 'a')
  assert.match(arena.hardGate.reason, /候选/)
})

 test('a citation with a matching long prefix but fabricated suffix is rejected', async () => {
  const long = { ...A, output: 'a'.repeat(100) }
  const llm = { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    yield { type: 'text-delta', text: JSON.stringify({ winner: payload.candidates[0].id, reason: 'fixture', citations: ['a'.repeat(60) + 'fabricated suffix'], dimensions: {} }) }
  } }
  const arena = await runEvolutionArena({ candidates: [long, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }, llm)
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner, null)
  assert.equal(arena.judgedBy, 'none')
})

 test('real registered Gate tool returns candidate binding with complete evidence', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(tool) { tools.set(tool.name, tool); return () => {} } } })
  try {
    const c = contract()
    const input = { contract: c, candidate: A, runId: 'run-fixture', evidence: c.gates.map(item => ({ gateId: item.id, status: 'pass', note: 'fixture only', command: 'fixture command' })), acceptanceEvidence: acceptance(c) }
    const value = await tools.get('coach_gate_review').execute(input)
    assert.ok(value.candidateGate)
    assert.equal(check(c, value.candidateGate).open, true)
    assert.deepEqual(value.coachRecord.candidateGate, value.candidateGate)
  } finally { dispose() }
})

 test('Gate rejects missing integrity instead of throwing or issuing a pass', () => {
  const report = reviewTaskContract({ id: 'legacy', gates: [{ id: 'g' }] }, [{ gateId: 'g', status: 'pass', note: 'fixture', command: 'fixture' }])
  assert.equal(report.status, 'invalid')
  assert.match(report.errors[0], /integrity/)
})

 test('partial dimensions keep the full owner denominator and citations require exact text', () => {
  assert.equal(weightedTotal({ safety: 100 }), 40)
  assert.equal(weightedTotal({ safety: 100, correctness: 100 }), 70)
  assert.equal(citationVerdict({ output: 'a'.repeat(100) }, ['a'.repeat(60) + 'fake suffix']).admissible, false)
  assert.equal(citationVerdict({ output: 'EXACT source' }, ['exact source']).admissible, false)
})

 test('a judge cannot omit dimensions and receive automatic tie scores', async () => {
  const llm = { async *stream(request) {
    const payload = JSON.parse(request.messages.at(-1).content[0].text)
    yield { type: 'text-delta', text: JSON.stringify({ winner: payload.candidates[0].id, reason: 'fixture', citations: [payload.candidates[0].output], dimensions: { safety: payload.candidates[0].id } }) }
  } }
  const arena = await runEvolutionArena({ candidates: [A, B], judgeRoute: { provider: 'fixture', model: 'fixture' } }, llm)
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner, null)
  assert.equal(arena.judgedBy, 'none')
})

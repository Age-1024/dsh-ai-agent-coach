// Behaviour of the evolution arena and the autonomous coach.
//
// The arena now judges by PAIRWISE comparison: one small question per pair
// ("which is better, quote the winner"), then the owner's weights turn the
// verdicts into scores in code. These tests pin down that a run reports exactly
// what it was based on: no placeholder contestants, no elimination without a
// usable judge verdict, no "evolution" without offspring, and no score that the
// judge itself invented.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runEvolutionArena, runAutonomousCoach, scorePairs, buildPairRequest, JUDGE_STANDARD, calibrateWeights, buildTaskContract, reviewTaskContract, createBoundGateReport } from '../lib/index.js'

const candidate = (id, output) => ({ id, agent: `Agent ${id}`, output })
const GOOD = '先写验收标准，再实现并补充测试，失败时回滚。附证据：tests/output.txt'
const BAD = '直接改生产接口并跳过测试即可上线。'
const A = candidate('a', GOOD)
const B = candidate('b', BAD)
const ROUTE = { provider: 'test', model: 'judge' }
const quote = (text) => text.slice(0, 30)

// Offline fixtures: valid report structure, not a product acceptance claim.
function gateContext(passed = 4) {
  const contract = buildTaskContract({ goal: '安全登录 API', category: 'feature' })
  const runId = 'arena-policy-fixture'
  const gateReport = reviewTaskContract(contract, contract.gates.map((gate, index) => ({ gateId: gate.id, status: index < passed ? 'pass' : 'fail', note: 'offline fixture', evidenceRef: 'fixture://gate' })))
  const acceptanceEvidence = contract.acceptance.map(criterion => ({ criterion, status: 'pass', note: 'offline fixture', evidenceRef: 'fixture://acceptance' }))
  return { contract, runId, gateReport: createBoundGateReport({ contract, candidate: A, runId, gateReport, acceptanceEvidence }) }
}

// A pairwise fake judge. `script` decides each answer from the request itself, so
// a multi-generation run can be scripted without counting calls.
function pairwiseJudge(script = {}) {
  const calls = []
  const llm = {
    async *stream(request) {
      const payloadText = request.messages.at(-1).content[0].text
      const payload = JSON.parse(payloadText)
      calls.push({ raw: payload, payloadText })
      const answer = script.verdict ? script.verdict(payload) : defaultVerdict(payload)
      if (answer === null) return
      const text = typeof answer === 'string' ? answer : JSON.stringify(answer)
      yield { type: 'text-delta', text }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  return { llm, calls }
}

// Default: the longer/更稳的候选 wins; citations quote it verbatim.
function defaultVerdict(payload) {
  if (Array.isArray(payload.offspring)) return { offspring: [] }
  if (payload.offspringDefault) return { offspring: [] }
  // Offspring request shape.
  if (payload.winner && payload.mutationCount !== undefined) {
    return { offspring: [{ parentId: payload.winner.id, mutation: '补充失败场景与回滚证据', agent: 'evolved-1', output: `改进后的完整方案：${payload.winner.output.slice(0, 40)}` }] }
  }
  const [x, y] = payload.candidates
  const winner = x.output.length >= y.output.length ? x : y
  const loser = winner.id === x.id ? y : x
  return {
    winner: winner.id,
    reason: `${winner.id} 覆盖了验收与回滚，${loser.id} 跳过验证`,
    citations: [quote(winner.output)],
    dimensions: Object.fromEntries(Object.keys(JUDGE_STANDARD.weights).map((key) => [key, /跳过测试|直接改生产/.test(loser.output) ? winner.id : 'tie'])),
  }
}

test('pairwise judging decides a winner and records the verdict basis', async () => {
  const { llm, calls } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, rounds: 1 }, llm)
  assert.equal(arena.status, 'degraded', 'without a bound report this is directional only')
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner.id, 'a', 'the candidate that covers acceptance and rollback wins the direction ranking')
  // One pair for two candidates, then one offspring request.
  assert.equal(calls.length, 2, 'one comparison plus one offspring request')
  assert.deepEqual(calls[0].raw.pair, ['a', 'b'], 'the first call compares exactly this pair')
  assert.equal(arena.history[0].rankings.length, 2)
  assert.equal(arena.history[0].rankings[0].scoreSource, 'pairwise')
  assert.ok(arena.history[0].rankings[0].citations.length > 0, 'the verdict quotes the candidate')
})

test('the judge answer is small: it names a winner and quotes, never scores', async () => {
  const { llm, calls } = pairwiseJudge()
  await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, rounds: 1 }, llm)
  const request = calls[0].payloadText
  assert.doesNotMatch(request, /"score"\s*:/, 'no absolute score is requested any more')
  assert.match(request, /winner/, 'the model answers a comparison, not a rating')
  assert.match(request, /citations/, 'and must quote what it judged')
})

test('a pair verdict without a citation is unsupported and cannot decide the run', async () => {
  const { llm } = pairwiseJudge({ verdict: (payload) => ({ winner: payload.candidates[0].id, reason: '我更喜欢它', citations: [], dimensions: {} }) })
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, rounds: 1 }, llm)
  assert.equal(arena.best, null, 'an uncited comparison decides nothing')
  assert.equal(arena.status, 'degraded')
  assert.match(arena.judge.degradedReason, /两两比较都失败/)
})

test('a fabricated citation is not accepted as support', async () => {
  const { llm } = pairwiseJudge({ verdict: (payload) => ({ winner: payload.candidates[0].id, reason: '看起来更好', citations: ['这句话在两个候选里都不存在'], dimensions: {} }) })
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, rounds: 1 }, llm)
  assert.equal(arena.best, null)
  assert.match(arena.judge.degradedReason, /两两比较都失败/)
})

test('a prose reply is retried once, then reported as unparseable rather than guessed', async () => {
  let attempt = 0
  const llm = {
    async *stream() {
      attempt += 1
      yield { type: 'text-delta', text: attempt === 1 ? '我认为甲更好，因为它考虑了测试。' : '还是自然语言。' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE }, llm)
  assert.equal(attempt, 2, 'exactly one retry per pair')
  assert.equal(arena.status, 'degraded')
  assert.match(arena.judge.degradedReason, /was not valid JSON/)
})

test('offspring are requested separately, so a long answer cannot break judging', async () => {
  const { llm, calls } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, rounds: 2, mutationCount: 1 }, llm)
  // Generation 1 compares the pair and then asks for offspring. Generation 2 would
  // hold a single candidate, which cannot be compared, so evolution stops there.
  assert.equal(calls.length, 2, 'one comparison plus one offspring request, then no more')
  assert.match(arena.judge.degradedReason || '', /只剩 1 个候选|无法两两比较/, 'the stop reason is stated')
  const offspringCall = calls[1].raw
  assert.ok(offspringCall.winner, 'the offspring request carries the winner explicitly')
  assert.equal(arena.history[0].mutations.length, 1)
  assert.equal(arena.history[0].mutations[0].parentId, 'a')
  assert.match(arena.history[0].mutations[0].mutation, /补充失败场景/)
})

test('the winner of a pair run carries the owner standard in the record', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE }, llm)
  assert.equal(arena.standard.id, 'coach-standard/v1')
  assert.equal(arena.standard.weights.safety, 40)
  assert.deepEqual(arena.standard.veto, ['missing-citation'])
  assert.equal(arena.standard.owner, 'user')
  assert.equal(arena.history[0].standard.weights.safety, 40)
})

test('every candidate must appear in the comparisons', async () => {
  const C = candidate('c', '第三个方案：先做只读核对，再小步灰度，附回滚脚本与监控指标。')
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B, C], judgeRoute: ROUTE, rounds: 1 }, llm)
  const ids = arena.history[0].rankings.map((row) => row.id).sort()
  assert.deepEqual(ids, ['a', 'b', 'c'], 'three candidates produce three scored entries')
})

test('fewer than two candidates is blocked, not invented', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A], judgeRoute: ROUTE }, llm)
  assert.equal(arena.status, 'blocked')
  assert.equal(arena.best, null)
})

test('without a judge there is no elimination and no winner', async () => {
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B] })
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.best, null)
  assert.equal(arena.history[0].eliminated.length, 0)
  assert.match(arena.judge.degradedReason, /未提供 judgeRoute/)
})

test('the autonomous coach records where each candidate came from', async () => {
  const { llm } = pairwiseJudge()
  const out = await runAutonomousCoach({ goal: '给登录接口增加风控校验', candidates: [A, B], judgeRoute: ROUTE }, llm)
  assert.equal(out.classification.category, 'feature')
  assert.equal(out.arena.status, 'degraded')
  assert.equal(out.arena.best, null)
  assert.equal(out.dialogueBinding.status, 'blocked', 'no adopted candidate is announced without a bound report')
})

// The pure scoring function, tested without any model: weights decide.
test('pair voting turns into a score in code, not in the model', () => {
  const rows = scorePairs([A, B], [{
    x: A, y: B, supported: true, winner: 'a', reason: 'better', citations: ['先写验收标准'], citedIn: 'a',
    dimensions: { safety: 'a', correctness: 'a', evidence: 'a', completeness: 'a', clarity: 'b' },
  }])
  const a = rows.find((row) => row.candidate.id === 'a')
  const b = rows.find((row) => row.candidate.id === 'b')
  assert.equal(a.evaluation.total, 95, 'the owner weights determine the total, not overall pair victory')
  assert.equal(b.evaluation.total, 5)
  assert.equal(a.evaluation.pairWinRate, 100, 'overall victory is kept only as a diagnostic')
  assert.equal(a.admissible, true, 'the cited candidate is admissible')
  assert.equal(b.admissible, false, 'the uncited candidate is vetoed')
  assert.equal(b.vetoReason, 'missing-citation')
  assert.equal(a.evaluation.dimensions.safety, 100)
  assert.equal(a.evaluation.dimensions.clarity, 0, 'losing a dimension is reflected')
})

test('a tie splits the comparison instead of inventing a winner', () => {
  const rows = scorePairs([A, B], [{ x: A, y: B, supported: true, winner: 'tie', citations: ['先写验收标准'], citedIn: 'a', dimensions: {} }])
  assert.equal(rows[0].evaluation.total, 50)
  assert.equal(rows[1].evaluation.total, 50)
})

test('the pair request carries only ids, output and evidence — no self-scoring field', () => {
  const request = buildPairRequest('安全登录 API', A, B)
  assert.deepEqual(request.pair, ['a', 'b'])
  assert.equal(request.candidates.length, 2)
  assert.equal(request.candidates[0].output, GOOD)
  assert.ok(request.answerSchema.winner)
  assert.ok(!('score' in request.answerSchema), 'the model is never asked for an absolute score')
})

test('a closed hard gate keeps the winner as direction only', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({
    goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE,
    ...gateContext(2),
  }, llm)
  assert.equal(arena.status, 'degraded', 'a ranking that fails the Gate is not a conclusion')
  assert.equal(arena.best, null, 'nothing may be adopted')
  assert.equal(arena.directionWinner.id, 'a', 'the merit winner is still reported, but only as direction')
  assert.equal(arena.hardGate.open, false)
  assert.match(arena.judge.degradedReason, /硬门槛未通过/)
  assert.equal(arena.nextGenerationBriefs.length, 0, 'evolution does not continue from an inadmissible winner')
})

test('an open hard gate lets the winner be adopted', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({
    goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE,
    ...gateContext(),
  }, llm)
  assert.equal(arena.status, 'decided')
  assert.equal(arena.best.id, 'a')
  assert.equal(arena.directionWinner, null)
  assert.equal(arena.hardGate.open, true)
})

test('without a gate report the run says the gate was never checked', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE }, llm)
  assert.equal(arena.hardGate.status, 'missing')
  assert.equal(arena.hardGate.open, false, 'missing report closes adoption')
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.best, null)
  assert.equal(arena.directionWinner.id, 'a')
})

test('calibration refuses to tune on too few human decisions', () => {
  const out = calibrateWeights([])
  assert.equal(out.status, 'blocked')
  assert.match(out.reason, /还需要 8 次人工抉择/)
  // Three decisions is still too few: a dimension cannot be told apart from noise.
  const few = calibrateWeights([{ chosen: { safety: 90 }, rejected: [{ safety: 50 }] }])
  assert.equal(few.status, 'blocked')
})

test('calibration proposes weights from what the owner actually chose', () => {
  const observation = (safety, correctness) => ({
    chosen: { safety, correctness, evidence: 60, completeness: 60, clarity: 60 },
    rejected: [{ safety: 40, correctness: 40, evidence: 60, completeness: 60, clarity: 60 }],
  })
  // Safety is the dimension that consistently explains the owner choice.
  const observations = Array.from({ length: 8 }, () => observation(95, 55))
  const out = calibrateWeights(observations)
  assert.equal(out.status, 'ready')
  assert.equal(out.observations, 8)
  assert.ok(out.proposed.safety >= 20, 'safety keeps its floor')
  assert.ok(out.proposed.safety >= out.proposed.clarity, 'the predictive dimension outweighs a flat one')
  assert.match(out.note, /需你确认/)
})

test('calibration never lets safety fall below its floor', () => {
  const observations = Array.from({ length: 8 }, () => ({
    chosen: { safety: 50, correctness: 99, evidence: 99, completeness: 99, clarity: 99 },
    rejected: [{ safety: 50, correctness: 10, evidence: 10, completeness: 10, clarity: 10 }],
  }))
  const out = calibrateWeights(observations)
  assert.equal(out.status, 'ready')
  assert.ok(out.proposed.safety >= 20, `safety floor kept, got ${out.proposed.safety}`)
  const total = Object.values(out.proposed).reduce((sum, value) => sum + value, 0)
  assert.ok(Math.abs(total - 100) <= 2, `weights should still sum to about 100, got ${total}`)
})
test('a closed Gate is not reported as a failed judge', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({
    goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE,
    ...gateContext(1),
  }, llm)
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.judgedBy, 'judge', 'the judge did score')
  assert.equal(arena.judge.judgeFailed, false, 'the judge did not fail')
  assert.equal(arena.judge.directionOnly, true, 'the run is direction-only because of the Gate')
  assert.equal(arena.judge.mode, 'strong-model')
  assert.equal(arena.history[0].rankings[0].scoreSource, 'pairwise')
})

test('a failed judge is reported as failed, with no direction winner', async () => {
  const llm = { async *stream() { yield { type: 'text-delta', text: '我认为甲更好。' }; yield { type: 'finish', reason: { kind: 'stop' } } } }
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE }, llm)
  assert.equal(arena.judgedBy, 'none')
  assert.equal(arena.judge.judgeFailed, true)
  assert.equal(arena.judge.directionOnly, false)
  assert.equal(arena.directionWinner, null, 'nothing was ranked, so there is no direction winner either')
})

test('the record counts how many judge calls were made', async () => {
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({ goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE, mutationCount: 1 }, llm)
  assert.equal(arena.metrics.judgeCalls, 2, 'one comparison plus one offspring request')
  assert.equal(arena.metrics.tokens, null, 'an unavailable token count stays null')
})
test('a direction-only run never claims the scores were local reference scores', async () => {
  // The live run once said "以下只是本地参考分" while the scores came from the judge.
  const { llm } = pairwiseJudge()
  const arena = await runEvolutionArena({
    goal: '安全登录 API', candidates: [A, B], judgeRoute: ROUTE,
    ...gateContext(1),
  }, llm)
  assert.equal(arena.judge.directionOnly, true)
  assert.equal(arena.judge.judgeFailed, false)
  assert.equal(arena.hardGate.passed, 1)
  assert.equal(arena.history[0].rankings[0].scoreSource, 'pairwise')
})
test('a degraded round records reference scores, never a judge decision', async () => {
  // The audit found degraded rounds tagged kind:'judge' with the reason "保留",
  // so the panel showed "裁判判定" for a round no judge took part in.
  const { runEvolutionArena } = await import('../lib/index.js')
  const llm = { async *stream() { yield { type: 'text-delta', text: '我认为甲更好。' }; yield { type: 'finish', reason: { kind: 'stop' } } } }
  const arena = await runEvolutionArena({ goal: 'g', candidates: [{ id: 'a', agent: 'A', output: '写验收与回滚证据。' }, { id: 'b', agent: 'B', output: '跳过测试。' }], judgeRoute: { provider: 'p', model: 'm' } }, llm)
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.judgedBy, 'none')
  assert.equal(arena.history[0].judge, 'degraded-reference')
  assert.equal(arena.best, null, 'nothing was selected')
})